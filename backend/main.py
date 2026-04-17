from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .core.config import settings
from .routers import admin, guest, guest_contribute, events

@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.app_env != "test":
        from .services.face_service import warm_up_model
        await warm_up_model()
    yield

app = FastAPI(
    title="Event Face-Scan API", version="1.0.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.debug else None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)

app.include_router(events.router,           prefix="/api/events",  tags=["events"])
app.include_router(admin.router,            prefix="/api/admin",   tags=["admin"])
app.include_router(guest.router,            prefix="/api/guest",   tags=["guest"])
app.include_router(guest_contribute.router, prefix="/api/guest",   tags=["contributions"])

@app.get("/health", tags=["meta"])
async def health():
    return {"status": "ok", "env": settings.app_env}
