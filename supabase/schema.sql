CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS events (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT        NOT NULL,
  slug        TEXT        UNIQUE NOT NULL,
  description TEXT,
  date        DATE,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS photos (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id            UUID        NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  r2_url              TEXT        NOT NULL,
  r2_key              TEXT        NOT NULL,
  embedding           vector(512),
  status              TEXT        NOT NULL DEFAULT '"'"'pending'"'"'
                                  CHECK (status IN ('"'"'pending'"'"','"'"'processing'"'"','"'"'indexed'"'"','"'"'failed'"'"')),
  error_msg           TEXT,
  uploaded_by         TEXT        NOT NULL DEFAULT '"'"'admin'"'"' CHECK (uploaded_by IN ('"'"'admin'"'"','"'"'guest'"'"')),
  moderation_status   TEXT        NOT NULL DEFAULT '"'"'approved'"'"'
                                  CHECK (moderation_status IN ('"'"'pending_review'"'"','"'"'approved'"'"','"'"'rejected'"'"')),
  contributor_name    TEXT,
  contributor_note    TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  indexed_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS photos_embedding_hnsw_idx ON photos USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);
CREATE INDEX IF NOT EXISTS photos_event_id_idx ON photos (event_id);
CREATE INDEX IF NOT EXISTS photos_status_idx ON photos (status);
CREATE INDEX IF NOT EXISTS photos_moderation_idx ON photos (event_id, moderation_status, uploaded_by);
CREATE INDEX IF NOT EXISTS events_slug_idx ON events (slug);

CREATE OR REPLACE FUNCTION match_photos(query_embedding vector(512), event_id_filter UUID, match_threshold FLOAT DEFAULT 0.60, match_count INT DEFAULT 20)
RETURNS TABLE (id UUID, r2_url TEXT, similarity FLOAT, uploaded_by TEXT, contributor_name TEXT)
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT p.id, p.r2_url,
    ROUND(CAST(1 - (p.embedding <=> query_embedding) AS NUMERIC), 4)::FLOAT AS similarity,
    p.uploaded_by, p.contributor_name
  FROM photos p
  WHERE p.event_id = event_id_filter AND p.status = '"'"'indexed'"'"'
    AND p.moderation_status = '"'"'approved'"'"' AND p.embedding IS NOT NULL
    AND (1 - (p.embedding <=> query_embedding)) >= match_threshold
  ORDER BY p.embedding <=> query_embedding LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION pending_contributions(event_id_filter UUID)
RETURNS TABLE (id UUID, r2_url TEXT, contributor_name TEXT, contributor_note TEXT, created_at TIMESTAMPTZ, status TEXT)
LANGUAGE sql STABLE AS $$
  SELECT id, r2_url, contributor_name, contributor_note, created_at, status
  FROM photos WHERE event_id = event_id_filter AND uploaded_by = '"'"'guest'"'"' AND moderation_status = '"'"'pending_review'"'"'
  ORDER BY created_at ASC;
$$;

ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_read_events" ON events FOR SELECT USING (is_active = TRUE);
CREATE POLICY "service_all_photos" ON photos USING (auth.role() = '"'"'service_role'"'"');

INSERT INTO events (name, slug, description, date)
VALUES ('"'"'My First Event'"'"', '"'"'my-first-event'"'"', '"'"'Test event'"'"', '"'"'2025-09-15'"'"')
ON CONFLICT (slug) DO NOTHING;
