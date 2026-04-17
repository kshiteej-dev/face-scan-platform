from fastapi import APIRouter, HTTPException
from supabase import create_client
from ..core.config import settings

router = APIRouter()
_supabase = create_client(settings.supabase_url, settings.supabase_service_key)

@router.get("/")
async def list_events():
    rows = _supabase.table("events").select("id, name, slug, description, date").eq("is_active", True).order("date", desc=True).execute()
    return {"events": rows.data or []}

@router.get("/{slug}")
async def get_event_by_slug(slug: str):
    row = _supabase.table("events").select("*").eq("slug", slug).eq("is_active", True).maybe_single().execute()
    if not row.data:
        raise HTTPException(404, "Event not found.")
    return row.data
