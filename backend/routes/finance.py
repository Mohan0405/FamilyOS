from fastapi import APIRouter
from services.monarch import get_credit_cards, get_spending_summary, get_budgets, sync_transactions
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

router = APIRouter()

class LoanOptimizerRequest(BaseModel):
    extra_payment: float = 0
    debts: Optional[List[dict]] = None  # frontend can pass local debts

@router.get("/credit-cards")
def credit_cards():
    """Get credit card balances + due dates from Monarch. Frontend stores locally."""
    return {"cards": get_credit_cards()}

@router.get("/spending")
def spending(month: str = None):
    """Get spending summary for a month (YYYY-MM)."""
    return get_spending_summary(month)

@router.get("/budgets")
def budgets():
    return {"budgets": get_budgets()}

@router.get("/transactions")
def transactions(days_back: int = 1):
    """Sync recent transactions from Monarch. Frontend stores locally."""
    txs = sync_transactions(days_back=days_back)
    return {"transactions": txs, "count": len(txs)}

@router.post("/loan-optimizer")
def loan_optimizer(req: LoanOptimizerRequest):
    """
    Avalanche method loan payoff calculator.
    Uses cards from Monarch or debts passed from frontend.
    """
    if req.debts:
        debts = req.debts
    else:
        cards = get_credit_cards()
        debts = [
            {
                "name": c.get('displayName'),
                "balance": abs(c.get('currentBalance', 0)),
                "apr": c.get('apr', 20.0),
                "minimum": max(25, abs(c.get('currentBalance', 0)) * 0.02)
            }
            for c in cards if c.get('currentBalance', 0) < 0
        ]

    if not debts:
        return {"error": "No debts found"}

    # Sort by APR descending (avalanche)
    debts.sort(key=lambda x: x.get('apr', 0), reverse=True)
    total_balance = sum(d['balance'] for d in debts)
    total_minimum = sum(d.get('minimum', 25) for d in debts)
    monthly_payment = total_minimum + req.extra_payment

    # Simulate payoff
    months = 0
    remaining = [d['balance'] for d in debts]
    total_interest = 0

    while sum(remaining) > 0.01 and months < 360:
        months += 1
        available = monthly_payment
        for i, debt in enumerate(debts):
            if remaining[i] <= 0:
                continue
            interest = remaining[i] * (debt.get('apr', 20) / 100 / 12)
            total_interest += interest
            remaining[i] += interest
            pay = min(available if i == 0 else debt.get('minimum', 25), remaining[i])
            remaining[i] -= pay
            available -= pay

    from dateutil.relativedelta import relativedelta
    payoff_date = (datetime.now() + relativedelta(months=months)).strftime('%b %Y')

    return {
        "total_balance": round(total_balance, 2),
        "extra_payment": req.extra_payment,
        "months_to_payoff": months,
        "payoff_date": payoff_date,
        "total_interest_saved": round(total_interest, 2),
        "strategy": "avalanche",
        "debts": debts
    }
