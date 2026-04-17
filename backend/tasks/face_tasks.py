import logging
from datetime import datetime, timezone
from celery import Celery
from supabase import create_client
from ..core.config import settings
from ..services.face_service import extract_embedding_sync
from ..services.r2_service import download_bytes

log = logging.getLogger(__name__)

celery_app = Celery("face_scan", broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(
    task_serializer="json", result_serializer="json", accept_content=["json"],
    timezone="UTC", enable_utc=True, task_acks_late=True,
    task_reject_on_worker_lost=True, worker_prefetch_multiplier=1,
)

def _supabase():
    return create_client(settings.supabase_url, settings.supabase_service_key)

@celery_app.task(bind=True, name="face_tasks.process_photo_embedding",
                 max_retries=3, default_retry_delay=30, soft_time_limit=120, time_limit=150)
def process_photo_embedding(self, photo_id: str, r2_key: str) -> dict:
    db = _supabase()
    db.table("photos").update({"status": "processing"}).eq("id", photo_id).execute()
    try:
        image_bytes = download_bytes(r2_key)
        embedding = extract_embedding_sync(image_bytes)
        if embedding is None:
            db.table("photos").update({"status": "failed", "error_msg": "no_face_detected"}).eq("id", photo_id).execute()
            return {"status": "failed", "photo_id": photo_id, "reason": "no_face_detected"}
        db.table("photos").update({
            "embedding": embedding, "status": "indexed",
            "indexed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", photo_id).execute()
        return {"status": "indexed", "photo_id": photo_id}
    except Exception as exc:
        db.table("photos").update({"status": "failed", "error_msg": str(exc)[:500]}).eq("id", photo_id).execute()
        raise self.retry(exc=exc, countdown=min(30 * (2 ** self.request.retries), 300))

@celery_app.task(name="face_tasks.reindex_photo")
def reindex_photo(photo_id: str) -> dict:
    db = _supabase()
    row = db.table("photos").select("r2_key").eq("id", photo_id).single().execute()
    if not row.data:
        return {"error": "photo_not_found"}
    return process_photo_embedding.apply(args=[photo_id, row.data["r2_key"]]).get()
