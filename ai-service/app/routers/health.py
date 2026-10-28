from fastapi import APIRouter

router = APIRouter()


@router.get("/api/ai/health")
def health():
    return {"success": True, "status": "healthy"}
