import logging
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from supabase import create_client
from ..core.config import settings
from ..services.face_service import extract_embedding
from ..services.r2_service import ALLOWED_EXTENSIONS, get_signed_url

log = logging.getLogger(__name__)
router = APIRouter()
_supabase = create_client(settings.supabase_url, settings.supabase_service_key)
SELFIE_MAX_BYTES = 8 * 1024 * 1024

@router.post("/match")
async def match_face(
    event_id: str = Form(...),
    selfie: UploadFile = File(...),
    threshold: float = Form(None, ge=0.0, le=1.0),
    limit: int = Form(None, ge=1, le=50),
):
    threshold = threshold if threshold is not None else settings.default_match_threshold
    limit = limit if limit is not None else settings.default_match_limit
    ev = _supabase.table("events").select("id, name").eq("id", event_id).eq("is_active", True).maybe_single().execute()
    if not ev.data:
        raise HTTPException(404, "Event not found or inactive.")
    if selfie.content_type not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, "Selfie must be JPEG, PNG, or WebP.")
    content = await selfie.read()
    if len(content) > SELFIE_MAX_BYTES:
        raise HTTPException(413, "Selfie too large (max 8 MB).")
    embedding = await extract_embedding(content)
    if embedding is None:
        raise HTTPException(422, detail={"code": "no_face_detected", "message": "We could not detect a clear face. Try better lighting and make sure your face is fully visible."})
    result = _supabase.rpc("match_photos", {"query_embedding": embedding, "event_id_filter": event_id, "match_threshold": threshold, "match_count": limit}).execute()
    matches = result.data or []
    if matches:
        photo_ids = [m["id"] for m in matches]
        keys_resp = _supabase.table("photos").select("id, r2_key").in_("id", photo_ids).execute()
        key_map = {r["id"]: r["r2_key"] for r in (keys_resp.data or [])}
    else:
        key_map = {}
    photos_out = []
    for m in matches:
        r2_key = key_map.get(m["id"])
        url = get_signed_url(r2_key) if r2_key else m["r2_url"]
        photos_out.append({"id": m["id"], "url": url, "similarity": m["similarity"]})
    return {"event": ev.data["name"], "matched": len(photos_out), "threshold": threshold, "photos": photos_out}
