from fastapi import APIRouter, UploadFile, File, HTTPException
from utils.receipt_parser import parse_receipt_image, enrich_items_with_nutrition

router = APIRouter()

@router.post("/scan")
async def scan_receipt(file: UploadFile = File(...)):
    """
    Upload receipt image → Claude Vision parses it →
    Returns structured data to frontend for local storage.
    """
    try:
        image_bytes = await file.read()
        receipt = parse_receipt_image(image_bytes)
        receipt['items'] = enrich_items_with_nutrition(receipt.get('items', []))
        return {"success": True, "receipt": receipt}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
