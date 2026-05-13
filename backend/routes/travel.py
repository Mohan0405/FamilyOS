from fastapi import APIRouter
from services.gmail import search_emails
from services.anthropic_client import ask_claude_json

router = APIRouter()

@router.get("/sync")
def sync_trips():
    """
    Parse Airbnb + flight confirmation emails.
    Returns trip data to frontend for local storage.
    """
    emails = search_emails(
        query='from:automated@airbnb.com OR subject:"booking confirmation" OR subject:"your trip"',
        max_results=10
    )

    trips = []
    for email in emails:
        try:
            parsed = ask_claude_json(
                prompt=f"Parse this travel confirmation:\nSubject: {email['subject']}\nBody: {email['body'][:2000]}",
                system="""Extract trip details. Return JSON:
{{
  "destination": "City, State/Country",
  "type": "airbnb|flight|hotel",
  "start_date": "YYYY-MM-DD",
  "end_date": "YYYY-MM-DD",
  "confirmation_code": "string or null",
  "property_name": "string or null"
}}"""
            )
            if parsed and parsed.get('start_date'):
                trips.append(parsed)
        except Exception as e:
            print(f"Trip parse error: {e}")
            continue

    return {"trips": trips, "count": len(trips)}
