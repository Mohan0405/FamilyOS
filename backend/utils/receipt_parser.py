import base64
import json
import os
from services.nutrition import search_by_name, score_product

def parse_receipt_image(image_bytes: bytes) -> dict:
    """Send receipt image to Claude Vision and extract structured data."""
    import anthropic
    client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
    image_b64 = base64.standard_b64encode(image_bytes).decode('utf-8')

    response = client.messages.create(
        model="claude-sonnet-4-20250514",
        max_tokens=1000,
        messages=[{
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": "image/jpeg",
                        "data": image_b64
                    }
                },
                {
                    "type": "text",
                    "text": """Parse this receipt. Return ONLY valid JSON:
{
  "store": "store name",
  "date": "YYYY-MM-DD",
  "total": number,
  "category": "Groceries|Household|Health|Restaurant|Online|Other",
  "items": [
    {"name": "item name", "price": number, "quantity": 1}
  ]
}"""
                }
            ]
        }]
    )

    raw = response.content[0].text.strip().replace("```json", "").replace("```", "")
    return json.loads(raw)

def enrich_items_with_nutrition(items: list) -> list:
    """Add nutrition scores to receipt items where possible."""
    enriched = []
    for item in items:
        name = item.get('name', '')
        products = search_by_name(name)
        if products:
            best = products[0]
            item['nutrition'] = best
            item['nutrition_score'] = score_product(best)
            item['nutriscore'] = best.get('nutriscore', 'N/A')
        enriched.append(item)
    return enriched
