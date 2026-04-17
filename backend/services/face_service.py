import asyncio
import io
import logging
from typing import Optional
import numpy as np
from PIL import Image
from ..core.config import settings

log = logging.getLogger(__name__)

def _load_deepface():
    from deepface import DeepFace
    return DeepFace

def extract_embedding_sync(image_bytes: bytes) -> Optional[list[float]]:
    DeepFace = _load_deepface()
    try:
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        img_array = np.array(img)
        results = DeepFace.represent(
            img_path=img_array,
            model_name=settings.deepface_model,
            enforce_detection=settings.deepface_enforce_detection,
            detector_backend=settings.deepface_detector,
            align=True,
            normalization="Facenet2018",
        )
        if not results:
            return None
        embedding = results[0]["embedding"]
        assert len(embedding) == 512
        return embedding
    except ValueError as exc:
        log.debug("No face detected: %s", exc)
        return None
    except Exception as exc:
        log.warning("Embedding extraction failed: %s", exc, exc_info=True)
        return None

async def extract_embedding(image_bytes: bytes) -> Optional[list[float]]:
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, extract_embedding_sync, image_bytes)

async def warm_up_model() -> None:
    log.info("Warming up DeepFace model %s", settings.deepface_model)
    blank = np.zeros((160, 160, 3), dtype=np.uint8)
    buf = io.BytesIO()
    Image.fromarray(blank).save(buf, format="JPEG")
    await extract_embedding(buf.getvalue())
    log.info("DeepFace warm-up complete.")
