import logging
from typing import Annotated
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile
from supabase import create_client
from ..core.config import settings
from ..services.r2_service import ALLOWED_EXTENSIONS, delete_photo, upload_photo
from ..tasks.face_tasks import process_photo_embedding

log = logging.getLogger(__name__)
router = APIRouter()
_supabase = create_client(settings.supabase_url, settings.supabase_service_key)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_BATCH_SIZE = 200

def require_admin(x_admin_key: Annotated[str | None, Header()] = None):
    if x_admin_key != settings.admin_api_key:
        raise HTTPException(status_code=403, detail="Invalid or missing X-Admin-Key header.")

@router.post("/upload", dependencies=[Depends(require_admin)])
async def upload_photos(
    event_id: Annotated[str, Form()],
    files: Annotated[list[UploadFile], File()],
):
    if len(files) > MAX_BATCH_SIZE:
        raise HTTPException(400, f"Max {MAX_BATCH_SIZE} files per request.")
    ev = _supabase.table("events").select("id").eq("id", event_id).maybe_single().execute()
    if not ev.data:
        raise HTTPException(404, "Event not found.")
    results = []
    for file in files:
        fname = file.filename or "upload"
        if file.content_type not in ALLOWED_EXTENSIONS:
            results.append({"filename": fname, "status": "rejected", "reason": "unsupported_type"})
            continue
        content = await file.read()
        if len(content) > MAX_UPLOAD_BYTES:
            results.append({"filename": fname, "status": "rejected", "reason": "file_too_large"})
            continue
        try:
            r2_url, r2_key = await upload_photo(content, file.content_type, event_id)
            row = _supabase.table("photos").insert({"event_id": event_id, "r2_url": r2_url, "r2_key": r2_key, "status": "pending"}).execute()
            photo_id = row.data[0]["id"]
            task = process_photo_embedding.delay(photo_id, r2_key)
            results.append({"filename": fname, "photo_id": photo_id, "task_id": task.id, "status": "enqueued"})
        except Exception as exc:
            log.exception("Upload failed for %s: %s", fname, exc)
            results.append({"filename": fname, "status": "error", "reason": str(exc)})
    ok = sum(1 for r in results if r["status"] == "enqueued")
    return {"accepted": ok, "rejected": len(results) - ok, "results": results}

@router.get("/events/{event_id}/stats", dependencies=[Depends(require_admin)])
async def get_event_stats(event_id: str):
    rows = _supabase.table("photos").select("status").eq("event_id", event_id).execute()
    counts: dict[str, int] = {}
    for r in rows.data:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    total = sum(counts.values())
    pct = round(counts.get("indexed", 0) / total * 100, 1) if total else 0
    return {"event_id": event_id, "total": total, "indexed": counts.get("indexed", 0),
            "pending": counts.get("pending", 0), "processing": counts.get("processing", 0),
            "failed": counts.get("failed", 0), "progress_pct": pct}

@router.post("/photos/{photo_id}/approve", dependencies=[Depends(require_admin)])
async def approve_contribution(photo_id: str):
    _supabase.table("photos").update({"moderation_status": "approved"}).eq("id", photo_id).execute()
    return {"photo_id": photo_id, "moderation_status": "approved"}

@router.post("/photos/{photo_id}/reject", dependencies=[Depends(require_admin)])
async def reject_contribution(photo_id: str, reason: str | None = None):
    _supabase.table("photos").update({"moderation_status": "rejected", "error_msg": reason or "Rejected by admin"}).eq("id", photo_id).execute()
    return {"photo_id": photo_id, "moderation_status": "rejected"}

@router.post("/events/{event_id}/contributions/approve-all", dependencies=[Depends(require_admin)])
async def approve_all_contributions(event_id: str):
    result = _supabase.table("photos").update({"moderation_status": "approved"}).eq("event_id", event_id).eq("uploaded_by", "guest").eq("moderation_status", "pending_review").execute()
    return {"approved": len(result.data or []), "event_id": event_id}

@router.get("/events/{event_id}/contributions", dependencies=[Depends(require_admin)])
async def list_pending_contributions(event_id: str):
    result = _supabase.rpc("pending_contributions", {"event_id_filter": event_id}).execute()
    return {"event_id": event_id, "pending": len(result.data or []), "photos": result.data or []}

@router.delete("/photos/{photo_id}", dependencies=[Depends(require_admin)])
async def delete_photo_endpoint(photo_id: str):
    row = _supabase.table("photos").select("r2_key").eq("id", photo_id).maybe_single().execute()
    if not row.data:
        raise HTTPException(404, "Photo not found.")
    delete_photo(row.data["r2_key"])
    _supabase.table("photos").delete().eq("id", photo_id).execute()
    return {"deleted": photo_id}
