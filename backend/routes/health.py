from fastapi import APIRouter

router = APIRouter()

@router.get("/ping")
def ping():
    """
    Health module data (growth logs) stored locally on device.
    Garmin + HealthKit integrations planned for Phase 2.
    """
    return {
        "status": "Health module ready",
        "storage": "local-device",
        "phase2": ["Garmin API (Pooja)", "Apple HealthKit (Mohan)"]
    }
