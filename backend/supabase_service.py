import csv
import io
import json
import logging
import shutil
import sqlite3
import threading
import time
import xml.sax.saxutils
from pathlib import Path
from typing import List, Dict, Any, Optional

_db_write_lock = threading.Lock()

from backend.config import (
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    SUPABASE_BUCKET,
    LOCAL_DOCS_DB_PATH,
    MANIFEST_DB_PATH,
    UPLOADS_DIR
)

logger = logging.getLogger(__name__)

# Supabase optional client initialization
try:
    from supabase import create_client, Client
    if SUPABASE_URL and SUPABASE_ANON_KEY:
        supabase_client: Optional[Client] = create_client(SUPABASE_URL, SUPABASE_ANON_KEY)
    else:
        supabase_client = None
except Exception as e:
    logger.warning(f"Live Supabase client skipped: {e}")
    supabase_client = None

_supabase_offline = False

def _get_sqlite_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(LOCAL_DOCS_DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    return conn

def _init_local_db():
    with _get_sqlite_conn() as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                slNo INTEGER,
                wellId TEXT,
                location TEXT,
                uploadedAt TEXT,
                status TEXT,
                remarks TEXT,
                depth TEXT,
                date TEXT,
                solution TEXT,
                fileType TEXT,
                fileName TEXT,
                fileSize TEXT,
                fileUrl TEXT,
                confidence REAL,
                ocrData TEXT,
                created_at REAL
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS idx_docs_filename ON documents(fileName);")
        conn.commit()

_init_local_db()

def get_existing_document(file_name: str) -> Optional[Dict[str, Any]]:
    """Checks if a document with the exact same fileName already exists in SQLite."""
    with _get_sqlite_conn() as conn:
        row = conn.execute("SELECT * FROM documents WHERE fileName = ?", (file_name,)).fetchone()
        if row:
            d = dict(row)
            if d.get("ocrData"):
                try:
                    d["ocrData"] = json.loads(d["ocrData"])
                except Exception:
                    pass
            return d
    return None

def purge_all_database_records() -> int:
    """Completely purges all document records from SQLite, manifest checkpoints, and uploads directory."""
    deleted_count = 0
    with _get_sqlite_conn() as conn:
        row = conn.execute("SELECT COUNT(*) as cnt FROM documents").fetchone()
        deleted_count = row["cnt"] if row else 0
        conn.execute("DELETE FROM documents")
        conn.commit()

    manifest_p = Path(MANIFEST_DB_PATH)
    if manifest_p.exists():
        try:
            with sqlite3.connect(str(manifest_p), timeout=30.0) as mconn:
                mconn.execute("DELETE FROM page_manifest")
                mconn.commit()
        except Exception as err:
            logger.warning(f"Manifest DB purge error: {err}")

    uploads_p = Path(UPLOADS_DIR)
    if uploads_p.exists():
        for item in uploads_p.iterdir():
            if item.is_dir():
                shutil.rmtree(item, ignore_errors=True)
            else:
                item.unlink(missing_ok=True)

    logger.info(f"Purged all database records ({deleted_count} documents cleared).")
    return deleted_count

_supabase_storage_warned = False

def upload_file_to_supabase(file_bytes: bytes, file_name: str, content_type: str) -> Dict[str, Any]:
    """Uploads document file directly to Supabase Storage or falls back to local storage URL."""
    global _supabase_storage_warned
    timestamp = int(time.time() * 1000)
    clean_name = "".join(c if c.isalnum() or c in ".-_" else "_" for c in file_name)
    file_path = f"telemetry-reports/{timestamp}_{clean_name}"
    
    if supabase_client:
        try:
            supabase_client.storage.from_(SUPABASE_BUCKET).upload(
                path=file_path,
                file=file_bytes,
                file_options={"content-type": content_type, "upsert": "true"}
            )
            public_url_resp = supabase_client.storage.from_(SUPABASE_BUCKET).get_public_url(file_path)
            return {
                "success": True,
                "file_path": file_path,
                "public_url": public_url_resp
            }
        except Exception as err:
            if not _supabase_storage_warned:
                logger.warning(f"Supabase Storage Upload (bucket: '{SUPABASE_BUCKET}'): {err}. Falling back to local storage serving.")
                _supabase_storage_warned = True

    return {
        "success": True,
        "file_path": file_path,
        "public_url": f"/api/files/cloud/{clean_name}"
    }

def insert_document_record(record: Dict[str, Any]) -> Dict[str, Any]:
    """Inserts parsed telemetry document record into local SQLite and Supabase with deduplication."""
    file_name = record.get("fileName", "Report.pdf")

    with _db_write_lock:
        with _get_sqlite_conn() as conn:
            # Deduplication: Check if document with identical fileName already exists
            existing = conn.execute("SELECT id, slNo FROM documents WHERE fileName = ?", (file_name,)).fetchone()
            if existing:
                doc_id = existing["id"]
                assigned_sl = existing["slNo"]
            else:
                doc_id = record.get("id") or f"doc_{int(time.time()*1000)}"
                row = conn.execute("SELECT COALESCE(MAX(slNo), 0) as max_sl FROM documents").fetchone()
                assigned_sl = (row["max_sl"] if row else 0) + 1

        new_doc = {
            "id": doc_id,
            "slNo": assigned_sl,
            "wellId": record.get("wellId", "UNKNOWN-WELL"),
            "location": record.get("location", "Offshore Basin"),
            "uploadedAt": record.get("uploadedAt") or time.strftime("%b %d, %Y %I:%M %p"),
            "status": record.get("status", "Pending"),
            "remarks": record.get("remarks", ""),
            "depth": record.get("depth", "N/A"),
            "date": record.get("date") or time.strftime("%Y-%m-%d"),
            "solution": record.get("solution", "Pending supervisor sign-off"),
            "fileType": record.get("fileType", "PDF"),
            "fileName": record.get("fileName", "Report.pdf"),
            "fileSize": record.get("fileSize", "1.2 MB"),
            "fileUrl": record.get("fileUrl", ""),
            "confidence": record.get("confidence", 0.95),
            "ocrData": record.get("ocrData", {})
        }

        # Synchronize caller record so it holds the exact persisted doc ID & serial number
        record["id"] = new_doc["id"]
        record["slNo"] = new_doc["slNo"]

        # 1. Local SQLite persistence
        ocr_json = json.dumps(new_doc["ocrData"])
        with _get_sqlite_conn() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO documents 
                (id, slNo, wellId, location, uploadedAt, status, remarks, depth, date, solution, fileType, fileName, fileSize, fileUrl, confidence, ocrData, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                new_doc["id"], new_doc["slNo"], new_doc["wellId"], new_doc["location"],
                new_doc["uploadedAt"], new_doc["status"], new_doc["remarks"], new_doc["depth"],
                new_doc["date"], new_doc["solution"], new_doc["fileType"], new_doc["fileName"],
                new_doc["fileSize"], new_doc["fileUrl"], new_doc["confidence"], ocr_json, time.time()
            ))
            conn.commit()

        # Supabase storage only: zero writes to present database tables
        return new_doc

def fetch_all_documents() -> List[Dict[str, Any]]:
    """Fetches all indexed telemetry documents from local SQLite."""
    with _get_sqlite_conn() as conn:
        rows = conn.execute("SELECT * FROM documents ORDER BY slNo ASC, created_at ASC").fetchall()
        docs = []
        for r in rows:
            d = dict(r)
            if d.get("ocrData"):
                try:
                    d["ocrData"] = json.loads(d["ocrData"])
                except Exception:
                    pass
            docs.append(d)
        return docs

def update_document(doc_id: str, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Updates verified telemetry parameters in dedicated store."""
    with _get_sqlite_conn() as conn:
        set_clauses = []
        params = []
        for k, v in fields.items():
            set_clauses.append(f"{k} = ?")
            params.append(v)
        params.append(doc_id)

        if set_clauses:
            conn.execute(f"UPDATE documents SET {', '.join(set_clauses)} WHERE id = ?", params)
            conn.commit()

        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if row:
            doc = dict(row)
            if doc.get("ocrData"):
                try:
                    doc["ocrData"] = json.loads(doc["ocrData"])
                except Exception:
                    pass
            return doc
    return None

def delete_document(doc_id: str) -> bool:
    """Deletes document record from dedicated store."""
    with _get_sqlite_conn() as conn:
        conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        conn.commit()
    return True

def safe_xml_text(val: Any) -> str:
    if val is None:
        return ""
    return xml.sax.saxutils.escape(str(val))

def export_ml_training_dataset(format_type: str = "json") -> bytes:
    """Exports verified telemetry records in CSV, PDF, or JSON."""
    docs = fetch_all_documents()
    fmt = format_type.lower().strip()

    if fmt in ["json", "jsonl"]:
        if fmt == "json":
            export_payload = {
                "system": "ORIS Digital Documentation Telemetry",
                "exported_at": time.strftime("%Y-%m-%d %H:%M:%S UTC"),
                "total_records": len(docs),
                "records": docs
            }
            return json.dumps(export_payload, indent=2).encode("utf-8")
        else:
            return "\n".join([json.dumps(d) for d in docs]).encode("utf-8")

    if fmt == "pdf":
        from reportlab.lib.pagesizes import letter, landscape
        from reportlab.lib import colors
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        
        buf = io.BytesIO()
        doc_pdf = SimpleDocTemplate(buf, pagesize=landscape(letter), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontName='Helvetica-Bold', fontSize=16, leading=20)
        subtitle_style = ParagraphStyle('Sub', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=8.5, textColor=colors.HexColor('#dc2626'))
        cell_header_style = ParagraphStyle('Header', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=8, textColor=colors.white)
        cell_body_style = ParagraphStyle('Body', parent=styles['Normal'], fontName='Helvetica', fontSize=7, leading=9)

        elements = [
            Paragraph("ORIS DIGITAL DOCUMENTATION - TELEMETRY AUDIT REPORT", title_style),
            Paragraph(f"GENERATED: {time.strftime('%Y-%m-%d %H:%M:%S UTC')} | TOTAL WELL RECORDS: {len(docs)}", subtitle_style),
            Spacer(1, 10)
        ]

        headers = [
            Paragraph("Sl.No", cell_header_style),
            Paragraph("Well-ID", cell_header_style),
            Paragraph("Location", cell_header_style),
            Paragraph("Uploaded At", cell_header_style),
            Paragraph("Depth", cell_header_style),
            Paragraph("Status", cell_header_style),
            Paragraph("Remarks", cell_header_style),
            Paragraph("Supervisor Action", cell_header_style)
        ]
        table_data = [headers]
        for d in docs:
            table_data.append([
                Paragraph(safe_xml_text(d.get("slNo", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("wellId", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("location", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("uploadedAt", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("depth", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("status", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("remarks", "")), cell_body_style),
                Paragraph(safe_xml_text(d.get("solution", "")), cell_body_style),
            ])
        if not docs:
            table_data.append([Paragraph("-", cell_body_style), Paragraph("NO RECORDS", cell_body_style), Paragraph("", cell_body_style), Paragraph("", cell_body_style), Paragraph("", cell_body_style), Paragraph("", cell_body_style), Paragraph("", cell_body_style), Paragraph("", cell_body_style)])

        col_widths = [32, 75, 115, 85, 50, 60, 175, 150]
        t = Table(table_data, colWidths=col_widths, repeatRows=1)
        t.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#09090b')),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#d4d4d8')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')])
        ]))
        elements.append(t)
        doc_pdf.build(elements)
        buf.seek(0)
        return buf.getvalue()

    # CSV
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Sl.No", "Well-ID", "Location", "Uploaded At", "Depth", "Status", "Remarks", "Solution", "Confidence"])
    for d in docs:
        writer.writerow([d.get("slNo"), d.get("wellId"), d.get("location"), d.get("uploadedAt"), d.get("depth"), d.get("status"), d.get("remarks"), d.get("solution"), d.get("confidence")])
    return output.getvalue().encode("utf-8")
