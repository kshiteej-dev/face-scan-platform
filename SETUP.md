# Face Scan Platform - Setup & Deployment Guide

## Project Overview

A complete event photo discovery platform where guests can upload selfies to find photos of themselves, and photographers/admins can upload and manage photos.

### Tech Stack
- **Frontend**: Next.js 14 + TypeScript + Tailwind CSS
- **Backend**: FastAPI + Celery + Redis
- **Database**: Supabase (PostgreSQL with pgvector)
- **Storage**: Cloudflare R2
- **AI/ML**: DeepFace for face embeddings + MTCNN detection
- **Orchestration**: Docker Compose

## Prerequisites

- Python 3.10+
- Node.js 18+
- Docker & Docker Compose
- Supabase account with service key
- Cloudflare R2 bucket with credentials
- Redis (included in Docker Compose)

## Local Development Setup

### 1. Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv venv
source venv/Scripts/activate  # Windows: .\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# The Keras fix has already been applied:
# - tensorflow==2.15.0
# - keras==2.15.0
```

### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Create .env.local file
echo 'NEXT_PUBLIC_API_URL=http://localhost:8000' > .env.local
```

### 3. Database Setup

1. Create a Supabase project
2. Run the schema from `supabase/schema.sql`:
   - Go to Supabase → SQL Editor
   - Create new query
   - Paste `schema.sql` content
   - Execute
3. This creates:
   - `events` table
   - `photos` table with vector embeddings
   - RPC functions: `match_photos()`, `pending_contributions()`
   - Row-level security policies

### 4. Environment Variables

Create `.env` in project root:

```properties
# App
APP_ENV=development
DEBUG=true
ADMIN_API_KEY=your-secret-admin-key

# Frontend
ALLOWED_ORIGINS=["http://localhost:3000"]

# Supabase
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_KEY=your-service-key

# Cloudflare R2
R2_ACCESS_KEY_ID=your-r2-access-key
R2_SECRET_ACCESS_KEY=your-r2-secret
R2_BUCKET_NAME=your-bucket-name
R2_ENDPOINT_URL=https://your-account-id.r2.cloudflarestorage.com
R2_PUBLIC_URL=https://your-public-r2-url

# Redis (local Docker)
REDIS_URL=redis://localhost:6379/0

# Face Recognition
DEEPFACE_MODEL=Facenet512
DEEPFACE_DETECTOR=retinaface
DEEPFACE_ENFORCE_DETECTION=true
DEFAULT_MATCH_THRESHOLD=0.62
DEFAULT_MATCH_LIMIT=20
```

**Note**: Update `frontend/.env.local` with:
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Running the Project

### Option A: Docker Compose (Recommended)

```bash
docker-compose up -d

# Services will be available at:
# - API: http://localhost:8000
# - Frontend: http://localhost:3000 (run separately with 'npm run dev')
# - Flower (Celery monitoring): http://localhost:5555
# - Redis: localhost:6379
```

### Option B: Local Development

Terminal 1 - Backend API:
```bash
cd backend
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Terminal 2 - Celery Worker:
```bash
cd backend
celery -A tasks.face_tasks.celery_app worker --loglevel=info
```

Terminal 3 - Frontend:
```bash
cd frontend
npm run dev
```

Terminal 4 - Redis (if not using Docker):
```bash
redis-server
```

## API Endpoints

### Guest Routes (`/api/guest/`)
- `POST /match` - Match face from selfie to event photos
- `POST /contribute` - Submit photos as guest contributor

### Events (`/api/events/`)
- `GET /` - List all active events
- `GET /{slug}` - Get event details

### Admin (`/api/admin/`)
- `POST /upload` - Upload photographer photos
- `GET /events/{event_id}/stats` - Get event indexing progress
- `POST /photos/{photo_id}/approve` - Approve contributed photo
- `POST /photos/{photo_id}/reject` - Reject contributed photo
- `GET /events/{event_id}/contributions` - List pending reviews
- `POST /events/{event_id}/contributions/approve-all` - Bulk approve
- `DELETE /photos/{photo_id}` - Delete photo

All admin endpoints require `X-Admin-Key` header with value from `ADMIN_API_KEY`

## Web Interface Routes

- `/` - Guest search (main page)
- `/results` - Search results
- `/contribute` - Guest photo submission
- `/admin` - Admin panel

## Key Features

### 1. Face Matching
- Guests upload a selfie
- Backend extracts 512-D face embedding using DeepFace
- Query against Supabase pgvector index
- Return matching photos with similarity scores

### 2. Photo Management
- Admin bulk upload with background processing
- Guest contributions with moderation workflow
- Automatic face detection and embedding
- Retry logic for failed processing

### 3. Real-time Monitoring
- Flower UI for Celery task monitoring
- Event stats dashboard (indexed/processing/pending/failed counts)
- Progress bar for indexing completion

## Troubleshooting

### Keras Import Error
**Fixed**: Updated requirements.txt to use TensorFlow 2.15.0 + Keras 2.15.0

If still issues:
```bash
pip install --upgrade tensorflow keras
```

### Face Detection Failing
- Ensure DEEPFACE_ENFORCE_DETECTION matches your use case
- Check lighting in selfies/photos
- Verify DEEPFACE_MODEL and DEEPFACE_DETECTOR settings

### Database Connection Issues
- Verify Supabase credentials in `.env`
- Check that tables were created from schema.sql
- Test RPC functions manually in Supabase SQL editor

### Redis Connection Issues
- For local development, ensure Redis is running
- For Docker, verify redis service is healthy: `docker ps`
- Check REDIS_URL format: `redis://host:port/db`

### R2 Upload Issues
- Verify R2 credentials and bucket existence
- Check bucket CORS settings (allow POST)
- Ensure bucket name, endpoint, and public URL are correct

## Production Deployment

### Pre-deployment Checklist
- [ ] Update `APP_ENV=production`
- [ ] Set `DEBUG=false`
- [ ] Update all secrets in `.env`
- [ ] Update `ALLOWED_ORIGINS` for your domain
- [ ] Ensure database backups are configured
- [ ] Set up monitoring/alerting
- [ ] Configure log aggregation

### Deployment Options

#### Docker Registry
```bash
docker-compose -f docker-compose.prod.yml up -d
```

#### Kubernetes (via Helm)
```bash
helm install face-scan ./helm/chart
```

#### Cloud Platforms
- AWS ECS/Fargate
- Google Cloud Run
- Azure Container Instances
- Render, Railway, Vercel (frontend)

## Database Maintenance

### Monitor Embedding Index
```sql
-- Check index size
SELECT 
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE tablename = 'photos';
```

### Clean Up Failed Photos
```sql
DELETE FROM photos 
WHERE status = 'failed' 
AND created_at < NOW() - INTERVAL '30 days';
```

## Performance Optimization

### Frontend
- Images are stored in R2 with long cache headers
- Next.js image optimization enabled
- Lazy loading for result galleries

### Backend
- Connection pooling for Supabase
- Vector embedding caching in Celery
- HNSW index for O(log n) similarity search

### Database
- HNSW vector index with m=16, ef_construction=64
- BTree indexes on frequently filtered columns
- Row-level security policies

## Development Commands

```bash
# Run tests (when available)
pytest backend/tests -v

# Format code
black backend/

# Lint
flake8 backend/
eslint frontend/

# Database migrations
# (Manual via Supabase UI for now)

# Celery monitoring
celery -A tasks.face_tasks.celery_app flower

# Worker logs
celery -A tasks.face_tasks.celery_app worker --loglevel=debug
```

## Support & Contribution

For issues or improvements, check:
1. Backend logs: `docker logs face-scan-platform-api-1`
2. Celery logs: `docker logs face-scan-platform-worker-1`
3. Supabase dashboard for database issues
4. Browser DevTools for frontend errors

---

Last Updated: 2025-04-17
