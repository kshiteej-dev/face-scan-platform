import logging
import uuid
from functools import lru_cache
import boto3
from botocore.config import Config
from ..core.config import settings

log = logging.getLogger(__name__)
ALLOWED_EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}

@lru_cache(maxsize=1)
def _get_r2_client():
    return boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint_url,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        config=Config(signature_version="s3v4", retries={"max_attempts": 3, "mode": "standard"}),
        region_name="auto",
    )

async def upload_photo(file_bytes: bytes, content_type: str, event_id: str) -> tuple[str, str]:
    ext = ALLOWED_EXTENSIONS.get(content_type, "jpg")
    key = f"photos/{event_id}/{uuid.uuid4()}.{ext}"
    client = _get_r2_client()
    client.put_object(
        Bucket=settings.r2_bucket_name,
        Key=key,
        Body=file_bytes,
        ContentType=content_type,
        CacheControl="public, max-age=31536000, immutable",
    )
    url = f"{settings.r2_public_url.rstrip('/')}/{key}"
    return url, key

def get_signed_url(r2_key: str, expires_in: int = 3600) -> str:
    client = _get_r2_client()
    return client.generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.r2_bucket_name, "Key": r2_key},
        ExpiresIn=expires_in,
    )

def delete_photo(r2_key: str) -> None:
    _get_r2_client().delete_object(Bucket=settings.r2_bucket_name, Key=r2_key)

def download_bytes(r2_key: str) -> bytes:
    response = _get_r2_client().get_object(Bucket=settings.r2_bucket_name, Key=r2_key)
    return response["Body"].read()
