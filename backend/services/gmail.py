import os
import base64
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
import pickle

SCOPES = [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/drive.readonly'
]
TOKEN_FILE = "token.pickle"

def get_gmail_service():
    """Authenticate and return Gmail service."""
    creds = None
    if os.path.exists(TOKEN_FILE):
        with open(TOKEN_FILE, 'rb') as f:
            creds = pickle.load(f)

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            flow = InstalledAppFlow.from_client_secrets_file('credentials.json', SCOPES)
            creds = flow.run_local_server(port=0)
        with open(TOKEN_FILE, 'wb') as f:
            pickle.dump(creds, f)

    return build('gmail', 'v1', credentials=creds), creds

def search_emails(query: str, max_results: int = 20) -> list:
    """Search Gmail and return list of email bodies."""
    service, _ = get_gmail_service()
    results = service.users().messages().list(
        userId='me', q=query, maxResults=max_results
    ).execute()

    messages = results.get('messages', [])
    emails = []

    for msg in messages:
        full = service.users().messages().get(
            userId='me', id=msg['id'], format='full'
        ).execute()

        body = _extract_body(full)
        subject = _get_header(full, 'Subject')
        date = _get_header(full, 'Date')
        sender = _get_header(full, 'From')

        emails.append({
            'id': msg['id'],
            'subject': subject,
            'date': date,
            'from': sender,
            'body': body
        })

    return emails

def _extract_body(message: dict) -> str:
    """Extract plain text body from Gmail message."""
    payload = message.get('payload', {})

    # Direct body
    if payload.get('body', {}).get('data'):
        return base64.urlsafe_b64decode(payload['body']['data']).decode('utf-8', errors='ignore')

    # Multipart
    for part in payload.get('parts', []):
        if part.get('mimeType') == 'text/plain':
            data = part.get('body', {}).get('data', '')
            if data:
                return base64.urlsafe_b64decode(data).decode('utf-8', errors='ignore')

    return ""

def _get_header(message: dict, name: str) -> str:
    headers = message.get('payload', {}).get('headers', [])
    for h in headers:
        if h['name'].lower() == name.lower():
            return h['value']
    return ""
