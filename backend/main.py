from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os

load_dotenv()

from routes import finance, pantry, vault, receipts, health, travel, amazon

app = FastAPI(title="FamilyOS API", version="2.0.0")

# Allow React Native app on same network to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── ROUTES ──
app.include_router(finance.router,  prefix="/finance",  tags=["Finance"])
app.include_router(pantry.router,   prefix="/pantry",   tags=["Pantry"])
app.include_router(vault.router,    prefix="/vault",    tags=["Vault"])
app.include_router(receipts.router, prefix="/receipts", tags=["Receipts"])
app.include_router(health.router,   prefix="/health",   tags=["Health"])
app.include_router(travel.router,   prefix="/travel",   tags=["Travel"])
app.include_router(amazon.router,   prefix="/amazon",   tags=["Amazon"])

@app.get("/")
def root():
    return {"status": "FamilyOS API running ✅", "version": "2.0.0", "storage": "local-first"}

@app.get("/ping")
def ping():
    return {"status": "ok"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.getenv("APP_PORT", 8000)),
        reload=True
    )
