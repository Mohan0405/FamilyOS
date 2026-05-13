import subprocess

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import RedirectResponse, HTMLResponse

from services.drive import (
    get_auth_url,
    handle_oauth_callback,
    is_authenticated,
    list_vault_files,
    get_file_url,
)

_PORT = 8000   # keep in sync with uvicorn startup port

router = APIRouter()


# ── Auth ──────────────────────────────────────────────────────────────────

@router.get(
    "/auth",
    summary="Start Google OAuth flow",
    description="Opens Google sign-in in the browser. After login, Google redirects to /vault/auth/callback.",
)
def start_auth():
    """Redirect the browser to Google's OAuth consent screen."""
    try:
        auth_url = get_auth_url()
        return RedirectResponse(url=auth_url)
    except FileNotFoundError:
        raise HTTPException(
            status_code=500,
            detail="credentials.json not found in backend/. Download it from Google Cloud Console.",
        )


@router.get(
    "/auth/callback",
    summary="OAuth callback — do not call manually",
    description="Google redirects here after sign-in. Saves token.pickle and shows a success page.",
)
def auth_callback(
    code:  str = Query(..., description="Authorization code from Google"),
    state: str = Query(None, description="CSRF state token"),
    error: str = Query(None, description="Error from Google, if any"),
):
    if error:
        raise HTTPException(status_code=400, detail=f"Google OAuth error: {error}")

    try:
        handle_oauth_callback(code=code, state=state)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Token exchange failed: {e}")

    return HTMLResponse(
        content="""
        <html><body style="font-family:sans-serif;text-align:center;padding:60px;background:#06080d;color:#ede9df">
          <h1 style="color:#e8b84b">✅ Google Drive connected</h1>
          <p>You can close this tab and return to FamilyOS.</p>
          <p style="color:#7d7a96;font-size:13px">token.pickle saved — no need to log in again.</p>
        </body></html>
        """,
        status_code=200,
    )


@router.get(
    "/status",
    summary="Check Drive authentication status",
)
def auth_status():
    authenticated = is_authenticated()
    return {
        "authenticated": authenticated,
        "message": "Connected to Google Drive" if authenticated
                   else "Not authenticated — visit /vault/auth to connect",
    }


# ── Data ──────────────────────────────────────────────────────────────────

@router.get(
    "/sync",
    summary="List all files in the Family OS Vault Drive folder",
)
def sync_from_drive():
    """
    Returns file metadata (name, id, category, view_url).
    If no token exists, returns {"auth_required": true, "auth_url": "..."}
    and simultaneously opens the Mac browser to start the OAuth flow.
    """
    if not is_authenticated():
        auth_url = get_auth_url()
        local_auth = f"http://localhost:{_PORT}/vault/auth"

        # Auto-open the Mac browser so the user just has to sign in.
        # Non-blocking; silently ignored on non-macOS systems.
        try:
            subprocess.Popen(["open", local_auth])
        except Exception:
            pass

        return {
            "auth_required": True,
            "auth_url": local_auth,
            "message": "A browser window has opened on your Mac — sign in to Google, then tap Done in the app.",
        }

    try:
        files = list_vault_files()
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))

    return {"docs": files, "count": len(files)}


@router.get(
    "/file/{file_id}/url",
    summary="Get shareable view link for a Drive file",
)
def file_url(file_id: str):
    if not is_authenticated():
        raise HTTPException(status_code=401, detail="Not authenticated.")

    try:
        url = get_file_url(file_id)
    except RuntimeError as e:
        raise HTTPException(status_code=404, detail=str(e))

    return {"file_id": file_id, "url": url}
