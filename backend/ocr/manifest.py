import json
import sqlite3
import time
from typing import Dict, Any, List, Optional
from backend.config import MANIFEST_DB_PATH

class PageManifest:
    """
    Persistent SQLite checkpoint manifest. Tracks the status of every single page:
    - pending: queued for processing
    - processing: currently running through OCR
    - done: successfully parsed
    - escalated: escalated to GOT-OCR 2.0 second pass
    - failed: permanently failed after escalation
    Survives process restarts and enables instant resuming of batch jobs.
    """

    def __init__(self, db_path: str = MANIFEST_DB_PATH):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=30.0)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_connection() as conn:
            conn.execute("PRAGMA journal_mode=WAL;")
            conn.execute("""
                CREATE TABLE IF NOT EXISTS page_manifest (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL,
                    doc_id TEXT NOT NULL,
                    file_name TEXT NOT NULL,
                    page_number INTEGER NOT NULL,
                    page_id TEXT UNIQUE NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending',
                    engine_used TEXT,
                    confidence REAL DEFAULT 0.0,
                    duration_ms REAL DEFAULT 0.0,
                    error_message TEXT,
                    extracted_data TEXT,
                    created_at REAL NOT NULL,
                    updated_at REAL NOT NULL
                )
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_manifest_job ON page_manifest(job_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_manifest_status ON page_manifest(status)")
            conn.commit()

    def register_page(self, job_id: str, doc_id: str, file_name: str, page_number: int, page_id: str) -> bool:
        """Registers a page in the manifest. Ignores if already exists."""
        now = time.time()
        with self._get_connection() as conn:
            cur = conn.cursor()
            cur.execute("""
                INSERT OR IGNORE INTO page_manifest 
                (job_id, doc_id, file_name, page_number, page_id, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
            """, (job_id, doc_id, file_name, page_number, page_id, now, now))
            conn.commit()
            return cur.rowcount > 0

    def register_pages_batch(self, job_id: str, doc_id: str, file_name: str, pages: list) -> bool:
        """Registers multiple pages in a single batched SQLite transaction."""
        now = time.time()
        rows = [
            (job_id, doc_id, file_name, p.page_number, p.page_id, "pending", now, now)
            for p in pages
        ]
        with self._get_connection() as conn:
            conn.executemany("""
                INSERT OR IGNORE INTO page_manifest 
                (job_id, doc_id, file_name, page_number, page_id, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, rows)
            conn.commit()
        return True

    def get_page(self, page_id: str) -> Optional[Dict[str, Any]]:
        with self._get_connection() as conn:
            row = conn.execute("SELECT * FROM page_manifest WHERE page_id = ?", (page_id,)).fetchone()
            if row:
                d = dict(row)
                if d.get("extracted_data"):
                    try:
                        d["extracted_data"] = json.loads(d["extracted_data"])
                    except Exception:
                        pass
                return d
        return None

    def is_page_done(self, page_id: str) -> bool:
        """Returns True if page was already successfully processed."""
        page = self.get_page(page_id)
        return bool(page and page.get("status") in ["done", "escalated"] and page.get("extracted_data"))

    def update_page_status(
        self,
        page_id: str,
        status: str,
        engine_used: Optional[str] = None,
        confidence: float = 0.0,
        duration_ms: float = 0.0,
        error_message: Optional[str] = None,
        extracted_data: Optional[Dict[str, Any]] = None
    ):
        now = time.time()
        data_json = json.dumps(extracted_data) if extracted_data else None
        with self._get_connection() as conn:
            conn.execute("""
                UPDATE page_manifest 
                SET status = ?, engine_used = ?, confidence = ?, duration_ms = ?, error_message = ?, extracted_data = ?, updated_at = ?
                WHERE page_id = ?
            """, (status, engine_used, confidence, duration_ms, error_message, data_json, now, page_id))
            conn.commit()

    def get_job_summary(self, job_id: str) -> Dict[str, Any]:
        """Calculates batch throughput, error rates, and counts."""
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT status, count(*) as count, avg(duration_ms) as avg_duration, avg(confidence) as avg_confidence
                FROM page_manifest
                WHERE job_id = ?
                GROUP BY status
            """, (job_id,)).fetchall()

            summary = {
                "job_id": job_id,
                "total_pages": 0,
                "pending": 0,
                "processing": 0,
                "done": 0,
                "escalated": 0,
                "failed": 0,
                "avg_duration_ms": 0.0,
                "avg_confidence": 0.0,
            }
            total_durations = []
            total_confidences = []

            for r in rows:
                st = r["status"]
                cnt = r["count"]
                if st in summary:
                    summary[st] = cnt
                summary["total_pages"] += cnt
                if r["avg_duration"]:
                    total_durations.append(r["avg_duration"] * cnt)
                if r["avg_confidence"]:
                    total_confidences.append(r["avg_confidence"] * cnt)

            processed = summary["done"] + summary["escalated"]
            if processed > 0:
                summary["avg_duration_ms"] = round(sum(total_durations) / processed, 1)
                summary["avg_confidence"] = round(sum(total_confidences) / processed, 3)

            return summary

    def get_pages_for_document(self, doc_id: str) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT * FROM page_manifest 
                WHERE doc_id = ? 
                ORDER BY page_number ASC
            """, (doc_id,)).fetchall()
            results = []
            for r in rows:
                d = dict(r)
                if d.get("extracted_data"):
                    try:
                        d["extracted_data"] = json.loads(d["extracted_data"])
                    except Exception:
                        pass
                results.append(d)
            return results
