"""
Google Drive service for FamilyOS Vault.

Auth flow:
  1. GET /vault/auth          → browser opens Google sign-in
  2. GET /vault/auth/callback → code exchanged, token.pickle saved
  3. All subsequent calls use stored credentials (auto-refreshed)
"""

import os
import pickle
import json
from pathlib import Path

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

# ── Config ────────────────────────────────────────────────────────────────
SCOPES = [
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/drive.readonly",
]

BASE_DIR       = Path(__file__).parent.parent   # backend/
CREDENTIALS    = BASE_DIR / "credentials.json"
TOKEN_FILE     = BASE_DIR / "token.pickle"
VAULT_FOLDER   = "Family OS Vault"
REDIRECT_URI   = "http://localhost:8000/vault/auth/callback"

# In-memory state store for the OAuth round-trip (single-user home server)
_pending_state: dict = {}


# ── OAuth helpers ─────────────────────────────────────────────────────────

def is_authenticated() -> bool:
    """Return True if a valid (or refreshable) token exists."""
    creds = _load_creds()
    return bool(creds and (creds.valid or (creds.expired and creds.refresh_token)))


def get_auth_url() -> str:
    """
    Start the OAuth2 authorisation flow.
    Returns the Google sign-in URL.  Open it in a browser.
    """
    flow = _make_flow()
    auth_url, state = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",           # force refresh_token to be issued every time
    )
    _pending_state["state"] = state
    return auth_url


def handle_oauth_callback(code: str, state: str | None = None) -> None:
    """
    Exchange the auth code for tokens and persist them to token.pickle.
    Called by the /vault/auth/callback route.
    """
    flow = _make_flow()
    # state validation (best-effort for a home server)
    if state and _pending_state.get("state") and state != _pending_state["state"]:
        raise ValueError("OAuth state mismatch — possible CSRF attempt")

    flow.fetch_token(code=code)
    creds = flow.credentials
    _save_creds(creds)
    _pending_state.clear()


# ── Drive service ─────────────────────────────────────────────────────────

def get_drive_service():
    """Return an authenticated Drive v3 service, refreshing token if needed."""
    creds = _load_creds()

    if not creds:
        raise RuntimeError("Not authenticated. Visit /vault/auth to log in.")

    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        _save_creds(creds)

    if not creds.valid:
        raise RuntimeError("Token expired and could not be refreshed. Visit /vault/auth.")

    return build("drive", "v3", credentials=creds)


# ── Vault operations ──────────────────────────────────────────────────────

def list_vault_files() -> list[dict]:
    """
    Return all files inside the 'Family OS Vault' Drive folder,
    each annotated with an inferred category.
    """
    service     = get_drive_service()
    folder_id   = _find_vault_folder(service)
    if not folder_id:
        return []

    result = service.files().list(
        q=f"'{folder_id}' in parents and trashed=false",
        fields="files(id, name, mimeType, modifiedTime, webViewLink)",
        orderBy="name",
    ).execute()

    files = result.get("files", [])
    for f in files:
        f["category"] = _guess_category(f["name"])
        f["view_url"] = f.get("webViewLink") or _view_url(f["id"])

    return files


def get_file_url(file_id: str) -> str:
    """
    Return the shareable web-view link for a Drive file.
    Falls back to constructing the standard Drive URL if the API field is absent.
    """
    service = get_drive_service()
    try:
        meta = service.files().get(
            fileId=file_id,
            fields="id, name, mimeType, webViewLink",
        ).execute()
        return meta.get("webViewLink") or _view_url(file_id)
    except HttpError as e:
        raise RuntimeError(f"Drive API error fetching file {file_id}: {e}") from e


# ── Internal helpers ──────────────────────────────────────────────────────

def _make_flow() -> InstalledAppFlow:
    """Build an OAuth flow pointed at our FastAPI callback endpoint."""
    flow = InstalledAppFlow.from_client_secrets_file(
        str(CREDENTIALS), scopes=SCOPES
    )
    flow.redirect_uri = REDIRECT_URI
    return flow


def _load_creds() -> Credentials | None:
    if not TOKEN_FILE.exists():
        return None
    with open(TOKEN_FILE, "rb") as f:
        return pickle.load(f)


def _save_creds(creds: Credentials) -> None:
    with open(TOKEN_FILE, "wb") as f:
        pickle.dump(creds, f)


def _find_vault_folder(service) -> str | None:
    result = service.files().list(
        q=f"name='{VAULT_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false",
        fields="files(id)",
    ).execute()
    files = result.get("files", [])
    return files[0]["id"] if files else None


def _guess_category(filename: str) -> str:
    n = filename.lower()
    if any(k in n for k in ["w2", "1099", "tax", "1040"]):             return "Tax"
    if any(k in n for k in ["passport", "visa", "i-797", "i797",
                             "immigration"]):                           return "Immigration"
    if any(k in n for k in ["insurance", "policy", "life", "term"]):   return "Insurance"
    if any(k in n for k in ["license", "registration", "vehicle"]):    return "Vehicle"
    if any(k in n for k in ["prepaid", "college", "education"]):       return "Education"
    return "Other"


def _view_url(file_id: str) -> str:
    return f"https://drive.google.com/file/d/{file_id}/view?usp=sharing"
