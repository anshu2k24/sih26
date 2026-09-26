import os
import psycopg2
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.environ.get("DATABASE_URL")
if not DATABASE_URL:
    print("No DATABASE_URL found.")
    exit(1)

conn = psycopg2.connect(DATABASE_URL)
conn.autocommit = True
cur = conn.cursor()

# Ensure table structure
cur.execute("""
CREATE TABLE IF NOT EXISTS reports (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID,
    report_type     TEXT NOT NULL,
    well_id         TEXT,
    title           TEXT NOT NULL,
    generated_by    UUID,
    period_start    TIMESTAMPTZ,
    period_end      TIMESTAMPTZ,
    status          TEXT DEFAULT 'GENERATED',
    payload         JSONB,
    storage_path    TEXT,
    created_at      TIMESTAMPTZ DEFAULT now()
);
""")

# Also add report_id column or ensure text id support if needed
cur.execute("""
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reports' AND column_name = 'report_id') THEN
        ALTER TABLE reports ADD COLUMN report_id TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reports' AND column_name = 'current_md') THEN
        ALTER TABLE reports ADD COLUMN current_md NUMERIC;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reports' AND column_name = 'tvd') THEN
        ALTER TABLE reports ADD COLUMN tvd NUMERIC;
    END IF;
END $$;
""")

# Configure RLS policy
cur.execute("""
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access on reports" ON reports;
CREATE POLICY "Public access on reports" ON reports FOR ALL TO public USING (true) WITH CHECK (true);
""")

print("reports table and RLS policy configured successfully!")

cur.close()
conn.close()
