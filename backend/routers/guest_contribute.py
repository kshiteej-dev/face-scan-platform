import logging
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from supabase import create_client
from ..core.config import settings
from ..services.r2_service import ALLOWED_EXTENSIONS, upload_photo
from ..tasks.face_tasks import process_photo_embedding

log = logging.getLogger(__name__)
router = APIRouter()
_supabase = create_client(settings.supabase_url, settings.supabase_service_key)
MAX_FILES_PER_GUEST = 30
MAX_FILE_BYTES = 15 * 1024 * 1024

@router.post("/contribute")
async def contribute_photos(
    event_id: str = Form(...),
    files: list[UploadFile] = File(...),
    contributor_name: str | None = Form(None, max_length=80),
    contributor_note: str | None = Form(None, max_length=300),
):
    ev = _supabase.table("events").select("id, name").eq("id", event_id).eq("is_active", True).maybe_single().execute()
    if not ev.data:
        raise HTTPException(404, "Event not found or not active.")
    if len(files) > MAX_FILES_PER_GUEST:
        raise HTTPException(400, f"Maximum {MAX_FILES_PER_GUEST} photos per submission.")
    results = []
    for file in files:
        fname = file.filename or "photo"
        if file.content_type not in ALLOWED_EXTENSIONS:
            results.append({"filename": fname, "status": "rejected", "reason": "Only JPEG, PNG, and WebP are accepted."})
            continue
        content = await file.read()
        if len(content) > MAX_FILE_BYTES:
            results.append({"filename": fname, "status": "rejected", "reason": "File too large (max 15 MB)."})
            continue
        try:
            r2_url, r2_key = await upload_photo(content, file.content_type, event_id)
            row = _supabase.table("photos").insert({
                "event_id": event_id, "r2_url": r2_url, "r2_key": r2_key,
                "status": "pending", "uploaded_by": "guest",
                "moderation_status": "pending_review",
                "contributor_name": contributor_name, "contributor_note": contributor_note,
            }).execute()
            photo_id = row.data[0]["id"]
            task = process_photo_embedding.delay(photo_id, r2_key)
            results.append({"filename": fname, "photo_id": photo_id, "task_id": task.id, "status": "submitted"})
        except Exception as exc:
            log.exception("Guest upload failed for %s: %s", fname, exc)
            results.append({"filename": fname, "status": "error", "reason": "Upload failed. Please try again."})
    accepted = sum(1 for r in results if r["status"] == "submitted")
    rejected = len(results) - accepted
    return {
        "event": ev.data["name"], "accepted": accepted, "rejected": rejected,
        "message": f"Thank you! {accepted} photo{'s' if accepted != 1 else ''} submitted for review.",
        "results": results,
    }
