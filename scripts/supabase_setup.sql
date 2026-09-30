-- ============================================================
-- eRTMAC-NWIS / ORIS Complete Supabase Database Schema
-- Run this in your Supabase SQL Editor:
-- https://supabase.com/dashboard/project/udqxkiavsbaybfckfgmq/sql/new
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enable pgvector if available (for semantic RAG search)
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pgvector extension could not be enabled, continuing without it.';
END $$;

-- 1. ORGANIZATIONS TABLE
CREATE TABLE IF NOT EXISTS organizations (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name         TEXT NOT NULL DEFAULT 'Default Organization',
    slug         TEXT UNIQUE NOT NULL DEFAULT 'default-org',
    license_code TEXT UNIQUE NOT NULL DEFAULT 'LIC-DEMO-001',
    created_at   TIMESTAMPTZ DEFAULT now(),
    updated_at   TIMESTAMPTZ DEFAULT now()
);

INSERT INTO organizations (id, name, slug, license_code)
VALUES ('00000000-0000-0000-0000-000000000001', 'eRTMAC Drilling Operations', 'ertmac-main', 'LIC-MAIN-001')
ON CONFLICT (id) DO NOTHING;

-- 2. USER PROFILES TABLE
CREATE TABLE IF NOT EXISTS profiles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id),
    email           TEXT UNIQUE,
    full_name       TEXT,
    role            TEXT NOT NULL DEFAULT 'ADMIN',
    is_active       BOOLEAN DEFAULT true,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT now(),
    updated_at      TIMESTAMPTZ DEFAULT now()
);

-- 3. WELLBORES TABLE
CREATE TABLE IF NOT EXISTS wellbores (
    id              TEXT PRIMARY KEY,
    organization_id UUID REFERENCES organizations(id),
    name            TEXT NOT NULL,
    slot_name       TEXT,
    latitude        DOUBLE PRECISION,
    longitude       DOUBLE PRECISION,
    spud_date       TIMESTAMPTZ,
    status          TEXT DEFAULT 'ACTIVE',
    created_at      TIMESTAMPTZ DEFAULT now()
);

INSERT INTO wellbores (id, name, slot_name, status)
VALUES ('15/9-F-15', 'Volve Well 15/9-F-15', 'Slot-15', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 4. DOCUMENTS TABLE (Primary Telemetry & Daily Drilling Reports)
CREATE TABLE IF NOT EXISTS documents (
    id                  TEXT PRIMARY KEY,
    "slNo"              INTEGER,
    "wellId"            TEXT DEFAULT 'UNKNOWN-WELL',
    location            TEXT DEFAULT 'Offshore Basin',
    "uploadedAt"        TEXT,
    status              TEXT DEFAULT 'Pending',
    remarks             TEXT DEFAULT '',
    depth               TEXT DEFAULT 'N/A',
    date                TEXT,
    solution            TEXT DEFAULT '',
    "fileType"          TEXT DEFAULT 'PDF',
    "fileName"          TEXT UNIQUE,
    "fileSize"          TEXT DEFAULT '',
    "fileUrl"           TEXT DEFAULT '',
    confidence          REAL DEFAULT 0.95,
    "ocrData"           JSONB DEFAULT '{}',
    "fileHash"          TEXT,
    -- Compatibility aliases for ertmac module
    filename            TEXT,
    storage_path        TEXT,
    document_type       TEXT DEFAULT 'PDF',
    checksum            TEXT,
    processing_status   TEXT DEFAULT 'COMPLETED',
    extraction_status   TEXT DEFAULT 'EXTRACTED',
    verification_status TEXT DEFAULT 'PENDING',
    source_metadata     JSONB DEFAULT '{}',
    organization_id     UUID REFERENCES organizations(id),
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_documents_filename ON documents(LOWER("fileName"));
CREATE INDEX IF NOT EXISTS idx_documents_filehash ON documents("fileHash");
CREATE INDEX IF NOT EXISTS idx_documents_wellid ON documents("wellId");

-- 5. HANDWRITTEN NOTES TABLE
CREATE TABLE IF NOT EXISTS handwritten_notes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID REFERENCES organizations(id),
    title               TEXT NOT NULL,
    raw_ocr_text        TEXT NOT NULL DEFAULT '',
    verified_text       TEXT NOT NULL DEFAULT '',
    source              TEXT DEFAULT 'handwritten',
    source_file_id      TEXT,
    storage_path        TEXT,
    public_url          TEXT,
    ocr_status          TEXT DEFAULT 'UPLOADED',
    verification_status TEXT DEFAULT 'NEEDS_REVIEW',
    confidence          DOUBLE PRECISION,
    confidence_level    TEXT DEFAULT 'UNKNOWN',
    latest_ocr_run_id   TEXT,
    structured_data     JSONB DEFAULT '{}',
    metadata            JSONB DEFAULT '{}',
    is_deleted          BOOLEAN DEFAULT false,
    created_by          TEXT DEFAULT 'system',
    verified_by         TEXT,
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now(),
    verified_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notes_created ON handwritten_notes(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_status ON handwritten_notes(verification_status);

-- 6. OCR RUNS TABLE (Historical tracking)
CREATE TABLE IF NOT EXISTS ocr_runs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    note_id             UUID REFERENCES handwritten_notes(id) ON DELETE CASCADE,
    organization_id     UUID REFERENCES organizations(id),
    provider            TEXT NOT NULL,
    model               TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'COMPLETED',
    confidence          DOUBLE PRECISION,
    raw_result          JSONB DEFAULT '{}',
    normalized_text     TEXT,
    processing_time_ms  INTEGER DEFAULT 0,
    error               TEXT,
    attempt             INTEGER DEFAULT 1,
    created_at          TIMESTAMPTZ DEFAULT now(),
    completed_at        TIMESTAMPTZ DEFAULT now()
);

-- 7. TIMELINE EVENTS TABLE
CREATE TABLE IF NOT EXISTS timeline_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id),
    well_id         TEXT DEFAULT '15/9-F-15',
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    event_type      TEXT NOT NULL DEFAULT 'DDR_EVENT',
    source          TEXT NOT NULL DEFAULT 'OPERATIONAL',
    md              DOUBLE PRECISION,
    title           TEXT NOT NULL,
    summary         TEXT,
    resource_id     TEXT,
    severity        TEXT DEFAULT 'INFO',
    metadata        JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_timeline_well ON timeline_events(well_id);
CREATE INDEX IF NOT EXISTS idx_timeline_time ON timeline_events(event_timestamp DESC);

-- 8. ALERTS TABLE
CREATE TABLE IF NOT EXISTS alerts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID REFERENCES organizations(id),
    well_id             TEXT DEFAULT '15/9-F-15',
    source              TEXT NOT NULL DEFAULT 'TELEMETRY_RULE',
    severity            TEXT NOT NULL DEFAULT 'INFO',
    status              TEXT NOT NULL DEFAULT 'ACTIVE',
    title               TEXT NOT NULL,
    description         TEXT,
    current_md          DOUBLE PRECISION,
    tvd                 DOUBLE PRECISION,
    evidence            TEXT,
    recommended_action  TEXT,
    disclaimer          TEXT DEFAULT 'AUTOMATED DETECTION',
    source_record       TEXT,
    deduplication_key   TEXT,
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alerts_well ON alerts(well_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);

-- 9. REPORTS TABLE
CREATE TABLE IF NOT EXISTS reports (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id),
    report_type     TEXT NOT NULL DEFAULT 'DDR',
    well_id         TEXT DEFAULT '15/9-F-15',
    title           TEXT NOT NULL,
    generated_by    TEXT DEFAULT 'system',
    period_start    TIMESTAMPTZ,
    period_end      TIMESTAMPTZ,
    status          TEXT DEFAULT 'GENERATED',
    payload         JSONB DEFAULT '{}',
    storage_path    TEXT,
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- 10. RAG PROVENANCE & CHUNKS TABLES
CREATE TABLE IF NOT EXISTS rag_documents (
    id              TEXT PRIMARY KEY,
    note_id         TEXT,
    source_version  INTEGER DEFAULT 1,
    content_hash    TEXT,
    status          TEXT DEFAULT 'INDEXED',
    chunk_count     INTEGER DEFAULT 0,
    indexed_at      TIMESTAMPTZ DEFAULT now(),
    updated_at      TIMESTAMPTZ DEFAULT now(),
    error_message   TEXT,
    source_file_id  TEXT
);

-- Disable Row Level Security on public data tables to allow easy API interaction
ALTER TABLE documents DISABLE ROW LEVEL SECURITY;
ALTER TABLE handwritten_notes DISABLE ROW LEVEL SECURITY;
ALTER TABLE ocr_runs DISABLE ROW LEVEL SECURITY;
ALTER TABLE timeline_events DISABLE ROW LEVEL SECURITY;
ALTER TABLE alerts DISABLE ROW LEVEL SECURITY;
ALTER TABLE reports DISABLE ROW LEVEL SECURITY;
ALTER TABLE wellbores DISABLE ROW LEVEL SECURITY;
ALTER TABLE organizations DISABLE ROW LEVEL SECURITY;
ALTER TABLE rag_documents DISABLE ROW LEVEL SECURITY;

-- Grant permissions to anon and authenticated roles
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
