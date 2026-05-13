from fastapi import APIRouter
from services.amazon import fetch_amazon_orders, get_expiring_returns
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter()

class OrdersRequest(BaseModel):
    orders: List[dict] = []
    days: Optional[int] = 7

@router.get("/sync")
def sync_orders():
    """Fetch Amazon orders from Gmail. Frontend receives and stores locally."""
    orders = fetch_amazon_orders()
    return {"orders": orders, "count": len(orders)}

@router.post("/returns/expiring")
def expiring_returns(req: OrdersRequest):
    """Frontend sends its local orders, we return which ones are expiring soon."""
    expiring = get_expiring_returns(req.orders, req.days)
    return {"expiring": expiring, "count": len(expiring)}
