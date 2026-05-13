from services.gmail import search_emails
from services.anthropic_client import ask_claude_json
from datetime import datetime, timedelta

def fetch_amazon_orders() -> list:
    """Fetch and parse Amazon order emails — returns JSON to frontend for local storage."""
    emails = search_emails(
        query='from:auto-confirm@amazon.com OR from:shipment-tracking@amazon.com',
        max_results=30
    )

    orders = []
    for email in emails:
        try:
            parsed = ask_claude_json(
                prompt=f"""Parse this Amazon email and extract order details.
Subject: {email['subject']}
Body: {email['body'][:2000]}""",
                system="""Extract Amazon order details. Return JSON:
{{
  "order_id": "string or null",
  "items": ["item name 1", "item name 2"],
  "total_amount": number or null,
  "order_date": "YYYY-MM-DD or null",
  "estimated_delivery": "YYYY-MM-DD or null",
  "status": "ordered|shipped|delivered|cancelled",
  "return_window_days": 30
}}"""
            )

            if parsed and parsed.get('order_id'):
                if parsed.get('order_date'):
                    order_dt = datetime.strptime(parsed['order_date'], '%Y-%m-%d')
                    return_days = parsed.get('return_window_days', 30)
                    parsed['return_deadline'] = (
                        order_dt + timedelta(days=return_days)
                    ).strftime('%Y-%m-%d')
                orders.append(parsed)
        except Exception as e:
            print(f"Error parsing email: {e}")
            continue

    return orders

def get_expiring_returns(orders: list, days_threshold: int = 7) -> list:
    """Filter orders where return window closes within N days.
    Frontend passes its locally stored orders for filtering."""
    today = datetime.now().date()
    threshold = today + timedelta(days=days_threshold)
    expiring = []
    for order in orders:
        deadline = order.get('return_deadline')
        if deadline:
            deadline_dt = datetime.strptime(deadline, '%Y-%m-%d').date()
            if today <= deadline_dt <= threshold:
                days_left = (deadline_dt - today).days
                order['days_left'] = days_left
                expiring.append(order)
    return sorted(expiring, key=lambda x: x['days_left'])
