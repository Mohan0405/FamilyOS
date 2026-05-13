import httpx
from services.anthropic_client import ask_claude_json

OPENFOODFACTS_URL = "https://world.openfoodfacts.org/api/v2"

def lookup_by_barcode(barcode: str) -> dict:
    """Look up product by barcode from Open Food Facts."""
    url = f"{OPENFOODFACTS_URL}/product/{barcode}.json"
    resp = httpx.get(url, timeout=10)
    if resp.status_code == 200:
        data = resp.json()
        if data.get('status') == 1:
            return _extract_nutrition(data['product'])
    return None

def search_by_name(name: str) -> list:
    """Search products by name, return top 3 matches."""
    url = f"https://world.openfoodfacts.org/cgi/search.pl"
    params = {
        'search_terms': name,
        'search_simple': 1,
        'action': 'process',
        'json': 1,
        'page_size': 3,
        'fields': 'product_name,nutriscore_grade,additives_n,nutriments,ecoscore_grade'
    }
    resp = httpx.get(url, params=params, timeout=10)
    if resp.status_code == 200:
        products = resp.json().get('products', [])
        return [_extract_nutrition(p) for p in products if p.get('product_name')]
    return []

def _extract_nutrition(product: dict) -> dict:
    """Extract relevant nutrition fields."""
    nutriments = product.get('nutriments', {})
    return {
        'name': product.get('product_name', 'Unknown'),
        'nutriscore': product.get('nutriscore_grade', 'unknown').upper(),
        'ecoscore': product.get('ecoscore_grade', 'unknown').upper(),
        'additives_count': product.get('additives_n', 0),
        'calories_per_100g': nutriments.get('energy-kcal_100g', 0),
        'sugar_per_100g': nutriments.get('sugars_100g', 0),
        'sodium_per_100g': nutriments.get('sodium_100g', 0),
        'protein_per_100g': nutriments.get('proteins_100g', 0),
        'fiber_per_100g': nutriments.get('fiber_100g', 0),
        'sat_fat_per_100g': nutriments.get('saturated-fat_100g', 0),
    }

def score_product(nutrition: dict) -> int:
    """
    Score a product 0-100 based on nutrition data.
    Higher = healthier. Rubric TBD with Pooja.
    """
    score = 50  # baseline

    nutriscore_map = {'A': 30, 'B': 15, 'C': 0, 'D': -15, 'E': -30, 'UNKNOWN': 0}
    score += nutriscore_map.get(nutrition.get('nutriscore', 'UNKNOWN'), 0)

    additives = nutrition.get('additives_count', 0)
    if additives == 0: score += 10
    elif additives <= 2: score += 5
    elif additives >= 5: score -= 10
    elif additives >= 10: score -= 20

    sodium = nutrition.get('sodium_per_100g', 0)
    if sodium > 1.0: score -= 10
    elif sodium > 0.5: score -= 5

    sugar = nutrition.get('sugar_per_100g', 0)
    if sugar > 20: score -= 10
    elif sugar > 10: score -= 5

    fiber = nutrition.get('fiber_per_100g', 0)
    if fiber > 5: score += 10
    elif fiber > 2: score += 5

    return max(0, min(100, score))
