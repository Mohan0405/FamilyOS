"""
Monarch Money sync via local MCP server.
Runs as nightly cron — pulls transactions, balances, credit cards.
Requires monarch-mcp running locally on Claude Desktop machine.
"""
import httpx
import os
from datetime import datetime, date
# Supabase removed — app is local-first; stub kept for route compatibility
get_supabase = None

# monarch-mcp exposes a local HTTP server when running
MONARCH_MCP_URL = os.getenv("MONARCH_MCP_URL", "http://localhost:3456")

def sync_transactions(days_back: int = 1):
    """Pull recent transactions and upsert to Supabase."""
    db = get_supabase()
    try:
        resp = httpx.post(f"{MONARCH_MCP_URL}/get_transactions", json={
            "start_date": f"{days_back} days ago",
            "limit": 100
        }, timeout=30)
        transactions = resp.json().get('transactions', [])

        for tx in transactions:
            db.table('transactions').upsert({
                'monarch_id': tx.get('id'),
                'date': tx.get('date'),
                'merchant': tx.get('merchant', {}).get('name'),
                'amount': tx.get('amount'),
                'category': tx.get('category', {}).get('name'),
                'account': tx.get('account', {}).get('displayName'),
                'pending': tx.get('pending', False),
            }, on_conflict='monarch_id').execute()

        return transactions
    except Exception as e:
        print(f"Monarch sync error: {e}")
        return []

def get_credit_cards() -> list:
    """Get credit card balances and due dates."""
    try:
        resp = httpx.post(f"{MONARCH_MCP_URL}/get_accounts", timeout=30)
        accounts = resp.json().get('accounts', [])
        return [a for a in accounts if a.get('type') == 'credit']
    except Exception as e:
        print(f"Monarch credit card error: {e}")
        return []

def get_spending_summary(month: str = None) -> dict:
    """Get spending by category for a given month."""
    if not month:
        month = datetime.now().strftime('%Y-%m')
    try:
        resp = httpx.post(f"{MONARCH_MCP_URL}/get_spending_summary", json={
            "start_date": f"{month}-01",
            "end_date": f"{month}-31"
        }, timeout=30)
        return resp.json()
    except Exception as e:
        print(f"Monarch spending error: {e}")
        return {}

def get_budgets() -> list:
    """Get current budget status."""
    try:
        resp = httpx.post(f"{MONARCH_MCP_URL}/get_budgets", timeout=30)
        return resp.json().get('budgets', [])
    except Exception as e:
        print(f"Monarch budget error: {e}")
        return []
