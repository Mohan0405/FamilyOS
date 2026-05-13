from fastapi import APIRouter, HTTPException
from services.nutrition import lookup_by_barcode, search_by_name, score_product
from pydantic import BaseModel
from typing import Optional, List

router = APIRouter()

class PantryLookup(BaseModel):
    name: Optional[str] = None
    barcode: Optional[str] = None

class PantryScoreRequest(BaseModel):
    items: List[dict] = []

@router.post("/lookup")
def lookup_item(req: PantryLookup):
    """
    Look up nutrition data for a product by name or barcode.
    Frontend stores the enriched item locally.
    """
    nutrition = None
    score = None

    if req.barcode:
        nutrition = lookup_by_barcode(req.barcode)
    elif req.name:
        results = search_by_name(req.name)
        nutrition = results[0] if results else None

    if nutrition:
        score = score_product(nutrition)

    return {
        "nutrition": nutrition,
        "score": score,
        "found": nutrition is not None
    }

@router.post("/score")
def score_pantry(req: PantryScoreRequest):
    """
    Frontend sends its local pantry items,
    we return overall household pantry health score.
    """
    scores = [i.get('nutrition_score') for i in req.items if i.get('nutrition_score')]
    avg = round(sum(scores) / len(scores)) if scores else 0

    # Simple insight
    low_score_items = [i['name'] for i in req.items
                       if i.get('nutrition_score') and i['nutrition_score'] < 40]
    insight = None
    if low_score_items:
        insight = f"{', '.join(low_score_items[:2])} dragging your score down"

    return {
        "score": avg,
        "total_items": len(req.items),
        "scored_items": len(scores),
        "insight": insight
    }
