import csv
import io
import json
import logging
import os
import re
import shutil
import sqlite3
import threading
import time
from datetime import datetime, timezone
import xml.sax.saxutils
from pathlib import Path
import math
from typing import List, Dict, Any, Optional, Tuple

_db_write_lock = threading.RLock()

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
    _sb_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or SUPABASE_ANON_KEY or "").strip()
    if SUPABASE_URL and _sb_key:
        supabase_client: Optional[Client] = create_client(SUPABASE_URL, _sb_key)
    else:
        supabase_client = None
except Exception as e:
    logger.warning(f"Live Supabase client skipped: {e}")
    supabase_client = None

_supabase_offline = False
_supabase_registered_wells_table_exists = True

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
                fileHash TEXT,
                latitude REAL,
                longitude REAL,
                created_at REAL
            )
        """)
        try:
            conn.execute("ALTER TABLE documents ADD COLUMN fileHash TEXT;")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE documents ADD COLUMN latitude REAL;")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE documents ADD COLUMN longitude REAL;")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE documents ADD COLUMN water_depth_m REAL;")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE documents ADD COLUMN operator TEXT;")
        except Exception:
            pass
        conn.execute("CREATE INDEX IF NOT EXISTS idx_docs_filename ON documents(fileName);")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS registered_wells (
                well_id TEXT PRIMARY KEY,
                name TEXT,
                field TEXT,
                operator TEXT,
                status TEXT,
                current_md REAL,
                tvd REAL,
                water_depth_m REAL,
                slot_name TEXT,
                source TEXT,
                latitude REAL,
                longitude REAL,
                last_timestamp TEXT,
                created_at REAL
            )
        """)
        try:
            conn.execute("ALTER TABLE registered_wells ADD COLUMN latitude REAL;")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE registered_wells ADD COLUMN longitude REAL;")
        except Exception:
            pass
        try:
            conn.execute("ALTER TABLE registered_wells ADD COLUMN water_depth_m REAL;")
        except Exception:
            pass

        # Seed from bundled JSON if documents table is empty (e.g. fresh cloud deployment)
        try:
            doc_cnt = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
            if doc_cnt == 0:
                seed_file = Path(__file__).resolve().parent / "seed_documents.json"
                if seed_file.exists():
                    logger.info(f"Seeding local SQLite documents from {seed_file}...")
                    with open(seed_file, "r", encoding="utf-8") as f:
                        seed_data = json.load(f)
                    for doc in seed_data:
                        ocr_str = json.dumps(doc.get("ocrData")) if isinstance(doc.get("ocrData"), (dict, list)) else (doc.get("ocrData") or "{}")
                        conn.execute("""
                            INSERT OR IGNORE INTO documents 
                            (id, slNo, wellId, location, uploadedAt, status, remarks, depth, date, solution, fileType, fileName, fileSize, fileUrl, confidence, ocrData, fileHash, latitude, longitude, water_depth_m, operator, created_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, (
                            doc.get("id"), doc.get("slNo"), doc.get("wellId"), doc.get("location"),
                            doc.get("uploadedAt"), doc.get("status"), doc.get("remarks"), doc.get("depth"),
                            doc.get("date"), doc.get("solution"), doc.get("fileType"), doc.get("fileName"),
                            doc.get("fileSize"), doc.get("fileUrl"), doc.get("confidence", 0.95), ocr_str,
                            doc.get("fileHash"), doc.get("latitude"), doc.get("longitude"),
                            doc.get("water_depth_m"), doc.get("operator"), doc.get("created_at") or time.time()
                        ))
                    logger.info(f"Successfully seeded {len(seed_data)} documents into local SQLite.")
        except Exception as seed_err:
            logger.warning(f"Document auto-seed warning: {seed_err}")

        conn.commit()

_init_local_db()

DEFAULT_FALLBACK_LAT = 27.4850
DEFAULT_FALLBACK_LON = 94.9200

def resolve_coordinates(well_id: Any, location: Any, raw_lat: Any = None, raw_lon: Any = None) -> Tuple[float, float]:
    """
    Resolves latitude and longitude coordinates:
    1. If raw_lat and raw_lon are valid non-zero numbers, returns them.
    2. Otherwise checks existing records matching well_id and location/basin.
    3. If matching well/basin found, adopts those coordinates.
    4. Otherwise falls back to default coordinates: lat=27.4850, long=94.9200.
    """
    def _to_float(v: Any) -> Optional[float]:
        if v is None:
            return None
        try:
            val = float(str(v).replace("°", "").replace("deg", "").strip())
            return val if not (math.isnan(val) or math.isinf(val)) else None
        except Exception:
            return None

    lat_num = _to_float(raw_lat)
    lon_num = _to_float(raw_lon)
    if lat_num is not None and lon_num is not None and not (lat_num == 0.0 and lon_num == 0.0):
        return round(lat_num, 6), round(lon_num, 6)

    clean_well = re.sub(r"[_\s\-]+", "", str(well_id or "")).lower().strip()
    clean_loc = str(location or "").strip().lower()

    if clean_well and clean_well not in ["unknownwell", "unknown", "none", "null", ""]:
        try:
            with _get_sqlite_conn() as conn:
                # 1. Check registered_wells first for matching well_id
                r_wells = conn.execute(
                    "SELECT well_id, field, latitude, longitude FROM registered_wells WHERE latitude IS NOT NULL AND longitude IS NOT NULL"
                ).fetchall()
                for rw in r_wells:
                    rw_id = re.sub(r"[_\s\-]+", "", str(rw["well_id"] or "")).lower().strip()
                    rw_field = str(rw["field"] or "").strip().lower()
                    if rw_id == clean_well:
                        if clean_loc and rw_field:
                            # Verify if basin/field matches or either is a substring
                            if (clean_loc in rw_field) or (rw_field in clean_loc):
                                w_lat = _to_float(rw["latitude"])
                                w_lon = _to_float(rw["longitude"])
                                if w_lat is not None and w_lon is not None:
                                    return round(w_lat, 6), round(w_lon, 6)
                        else:
                            w_lat = _to_float(rw["latitude"])
                            w_lon = _to_float(rw["longitude"])
                            if w_lat is not None and w_lon is not None:
                                return round(w_lat, 6), round(w_lon, 6)

                # 2. Check existing documents matching well_id and location
                r_docs = conn.execute(
                    "SELECT wellId, location, latitude, longitude FROM documents WHERE latitude IS NOT NULL AND longitude IS NOT NULL"
                ).fetchall()
                for rd in r_docs:
                    rd_id = re.sub(r"[_\s\-]+", "", str(rd["wellId"] or "")).lower().strip()
                    rd_loc = str(rd["location"] or "").strip().lower()
                    if rd_id == clean_well:
                        if clean_loc and rd_loc:
                            if (clean_loc in rd_loc) or (rd_loc in clean_loc):
                                d_lat = _to_float(rd["latitude"])
                                d_lon = _to_float(rd["longitude"])
                                if d_lat is not None and d_lon is not None:
                                    return round(d_lat, 6), round(d_lon, 6)
                        else:
                            d_lat = _to_float(rd["latitude"])
                            d_lon = _to_float(rd["longitude"])
                            if d_lat is not None and d_lon is not None:
                                return round(d_lat, 6), round(d_lon, 6)
        except Exception as e:
            logger.debug(f"Coordinate lookup failed: {e}")

    # Fallback to default specified coordinates
    return DEFAULT_FALLBACK_LAT, DEFAULT_FALLBACK_LON

def register_or_update_well(well_data: Dict[str, Any]) -> Dict[str, Any]:
    """Registers or updates a well discovered via document OCR or telemetry ingestion."""
    well_id = (
        well_data.get("well_id") 
        or well_data.get("wellId") 
        or well_data.get("well_name") 
        or well_data.get("wellName") 
        or ""
    ).strip()
    if not well_id or well_id.lower() in ["unknown well", "unknown-well", "unknown", "none", "null"]:
        return {}

    name = well_data.get("name") or well_data.get("well_name") or well_data.get("wellName") or f"Well {well_id}"
    field = well_data.get("field") or well_data.get("location") or "Assam / Offshore Basin"
    operator = well_data.get("operator") or "Equinor / ONGC"
    status = well_data.get("status") or "COMPLETED"
    
    raw_md = str(well_data.get("current_md") or 3000.0)
    clean_md = re.sub(r"[^\d.]", "", raw_md)
    try:
        current_md = float(clean_md) if clean_md else 3000.0
    except ValueError:
        current_md = 3000.0

    raw_tvd = well_data.get("tvd")
    if raw_tvd is not None:
        try:
            tvd = float(re.sub(r"[^\d.]", "", str(raw_tvd)))
        except ValueError:
            tvd = round(current_md * 0.88, 2)
    else:
        tvd = round(current_md * 0.88, 2)

    raw_wd = well_data.get("water_depth_m")
    if raw_wd is None:
        raw_wd = well_data.get("water_depth")
    try:
        water_depth_m = float(raw_wd) if raw_wd is not None else None
    except (ValueError, TypeError):
        water_depth_m = None

    slot_name = well_data.get("slot_name") or "Exploration Slot"
    source = well_data.get("source") or "Document OCR"
    last_timestamp = well_data.get("last_timestamp") or well_data.get("uploadedAt") or datetime.now(timezone.utc).isoformat()
    
    latitude, longitude = resolve_coordinates(well_id, field, well_data.get("latitude"), well_data.get("longitude"))

    with _db_write_lock:
        with _get_sqlite_conn() as conn:
            conn.execute("""
                INSERT INTO registered_wells 
                (well_id, name, field, operator, status, current_md, tvd, water_depth_m, slot_name, source, latitude, longitude, last_timestamp, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(well_id) DO UPDATE SET
                    name = CASE WHEN excluded.name IS NOT NULL AND excluded.name != '' THEN excluded.name ELSE registered_wells.name END,
                    field = CASE WHEN excluded.field IS NOT NULL AND excluded.field != '' THEN excluded.field ELSE registered_wells.field END,
                    operator = CASE WHEN excluded.operator IS NOT NULL AND excluded.operator != '' THEN excluded.operator ELSE registered_wells.operator END,
                    status = excluded.status,
                    current_md = CASE WHEN excluded.current_md > 0 THEN excluded.current_md ELSE registered_wells.current_md END,
                    tvd = CASE WHEN excluded.tvd > 0 THEN excluded.tvd ELSE registered_wells.tvd END,
                    water_depth_m = CASE WHEN excluded.water_depth_m IS NOT NULL THEN excluded.water_depth_m ELSE registered_wells.water_depth_m END,
                    latitude = CASE WHEN excluded.latitude IS NOT NULL THEN excluded.latitude ELSE registered_wells.latitude END,
                    longitude = CASE WHEN excluded.longitude IS NOT NULL THEN excluded.longitude ELSE registered_wells.longitude END,
                    last_timestamp = excluded.last_timestamp
            """, (well_id, name, field, operator, status, current_md, tvd, water_depth_m, slot_name, source, latitude, longitude, last_timestamp, time.time()))
            conn.commit()

        global _supabase_registered_wells_table_exists
        if supabase_client and not _supabase_offline and _supabase_registered_wells_table_exists:
            try:
                supabase_client.table("registered_wells").upsert({
                    "well_id": well_id,
                    "name": name,
                    "field": field,
                    "operator": operator,
                    "status": status,
                    "current_md": current_md,
                    "tvd": tvd,
                    "water_depth_m": water_depth_m,
                    "slot_name": slot_name,
                    "source": source,
                    "latitude": latitude,
                    "longitude": longitude,
                    "last_timestamp": last_timestamp
                }).execute()
            except Exception as e:
                err_str = str(e)
                if "PGRST205" in err_str or "Could not find the table" in err_str:
                    _supabase_registered_wells_table_exists = False
                logger.debug(f"Supabase registered_wells sync skipped: {e}")

    return {
        "well_id": well_id,
        "name": name,
        "field": field,
        "operator": operator,
        "status": status,
        "current_md": current_md,
        "tvd": tvd,
        "water_depth_m": water_depth_m,
        "slot_name": slot_name,
        "source": source,
        "latitude": latitude,
        "longitude": longitude,
        "last_timestamp": last_timestamp
    }

def get_registered_wells() -> List[Dict[str, Any]]:
    """Fetches all registered wells from SQLite."""
    with _get_sqlite_conn() as conn:
        rows = conn.execute("SELECT * FROM registered_wells ORDER BY created_at DESC").fetchall()
        return [dict(r) for r in rows]

def sync_wells_from_documents():
    """Extracts all well IDs present in documents table and ensures they are in registered_wells."""
    with _get_sqlite_conn() as conn:
        try:
            rows = conn.execute("""
                SELECT wellId, location, depth, status, uploadedAt, date, latitude, longitude, water_depth_m, ocrData 
                FROM documents 
                WHERE wellId IS NOT NULL AND TRIM(wellId) != ''
            """).fetchall()
        except Exception:
            rows = conn.execute("""
                SELECT wellId, location, depth, status, uploadedAt, date, latitude, longitude, ocrData 
                FROM documents 
                WHERE wellId IS NOT NULL AND TRIM(wellId) != ''
            """).fetchall()

        for r in rows:
            w_id = (r["wellId"] or "").strip()
            if w_id and w_id.lower() not in ["unknown well", "unknown", "none", "null"]:
                d_str = r["depth"] or "3000"
                clean_d = re.sub(r"[^\d.]", "", d_str)
                try:
                    num_depth = float(clean_d) if clean_d else 3000.0
                except ValueError:
                    num_depth = 3000.0

                raw_wd = r["water_depth_m"] if "water_depth_m" in r.keys() else None
                op_val = "Equinor / ONGC"
                field_val = r["location"] or "Assam / Offshore Basin"
                if r["ocrData"]:
                    try:
                        p_data = json.loads(r["ocrData"])
                        p_f = p_data.get("parsed_fields", {})
                        if raw_wd is None:
                            raw_wd = p_f.get("water_depth_m") or p_f.get("water_depth")
                        op_val = p_f.get("operator") or p_f.get("personnel") or op_val
                        if not field_val or "Offshore Basin" in field_val:
                            field_val = p_f.get("location") or field_val
                    except Exception:
                        pass
                try:
                    wd_val = float(raw_wd) if raw_wd is not None else None
                except (ValueError, TypeError):
                    wd_val = None

                register_or_update_well({
                    "well_id": w_id,
                    "name": f"Well {w_id}",
                    "field": field_val,
                    "operator": op_val,
                    "status": "COMPLETED",
                    "current_md": num_depth,
                    "tvd": round(num_depth * 0.88, 2),
                    "water_depth_m": wd_val,
                    "latitude": r["latitude"],
                    "longitude": r["longitude"],
                    "last_timestamp": r["uploadedAt"] or r["date"] or datetime.now(timezone.utc).isoformat(),
                    "source": "Document OCR"
                })

# Run sync on startup so any previously parsed wells populate registered_wells immediately
sync_wells_from_documents()

def get_existing_document(file_name: str, file_hash: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Checks if a document with identical fileHash or case-insensitive fileName already exists in SQLite."""
    with _get_sqlite_conn() as conn:
        row = None
        if file_hash:
            row = conn.execute("SELECT * FROM documents WHERE fileHash = ?", (file_hash,)).fetchone()
        if not row and file_name:
            clean_name = file_name.strip()
            row = conn.execute("SELECT * FROM documents WHERE LOWER(fileName) = LOWER(?)", (clean_name,)).fetchone()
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
        for attempt in range(2):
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
                err_msg = str(err)
                if ("Server disconnected" in err_msg or "ConnectionReset" in err_msg or "RemoteDisconnected" in err_msg) and attempt == 0:
                    time.sleep(0.2)
                    continue
                if not _supabase_storage_warned:
                    logger.warning(f"Supabase Storage Upload (bucket: '{SUPABASE_BUCKET}'): {err}. Falling back to local storage serving.")
                    _supabase_storage_warned = True
                break

    return {
        "success": True,
        "file_path": file_path,
        "public_url": f"/api/files/cloud/{clean_name}"
    }

def insert_document_record(record: Dict[str, Any]) -> Dict[str, Any]:
    """Inserts parsed telemetry document record into local SQLite and Supabase with deduplication."""
    file_name = record.get("fileName", "Report.pdf")
    file_hash = record.get("fileHash")

    with _db_write_lock:
        with _get_sqlite_conn() as conn:
            is_duplicate = False
            existing = None
            if file_hash:
                existing = conn.execute("SELECT id, slNo FROM documents WHERE fileHash = ?", (file_hash,)).fetchone()
            if not existing and file_name:
                clean_name = file_name.strip()
                existing = conn.execute("SELECT id, slNo FROM documents WHERE LOWER(fileName) = LOWER(?)", (clean_name,)).fetchone()

            if existing:
                doc_id = existing["id"]
                assigned_sl = existing["slNo"]
                is_duplicate = True
            else:
                doc_id = record.get("id") or f"doc_{int(time.time()*1000)}"
                row = conn.execute("SELECT COALESCE(MAX(slNo), 0) as max_sl FROM documents").fetchone()
                assigned_sl = (row["max_sl"] if row else 0) + 1
                is_duplicate = False

    raw_lat = record.get("latitude")
    raw_lon = record.get("longitude")
    if raw_lat is None or raw_lon is None:
        ocr_p = record.get("ocrData") or {}
        if isinstance(ocr_p, dict):
            p_fields = ocr_p.get("parsed_fields") or {}
            if raw_lat is None:
                raw_lat = p_fields.get("latitude")
            if raw_lon is None:
                raw_lon = p_fields.get("longitude")
    try:
        latitude = float(raw_lat) if raw_lat is not None else None
    except (ValueError, TypeError):
        latitude = None
    try:
        longitude = float(raw_lon) if raw_lon is not None else None
    except (ValueError, TypeError):
        longitude = None

    # Resolve well identifier: if wellId does not exist, use well_name or parsed_fields
    p_fields = (record.get("ocrData") or {}).get("parsed_fields") or {}
    well_candidate = (
        record.get("wellId")
        or record.get("well_id")
        or record.get("well_name")
        or record.get("wellName")
        or p_fields.get("well_name")
        or p_fields.get("wellId")
        or p_fields.get("well_id")
        or ""
    )
    invalid_well_ids = {
        "unknown-well", "unknown well", "unknown", "null", "none", "n/a", 
        "identification", "identifier", "well", "type", "clean", 
        "1d", "y", "report", "well identification", ""
    }
    if not well_candidate or str(well_candidate).strip().lower() in invalid_well_ids:
        fn_well = SchemaParser._extract_well_from_filename(file_name)
        if fn_well:
            well_candidate = fn_well
        else:
            well_candidate = "UNKNOWN-WELL"
    well_candidate = str(well_candidate).strip()

    raw_wd = record.get("water_depth_m")
    if raw_wd is None:
        raw_wd = record.get("water_depth")
    if raw_wd is None:
        ocr_p = record.get("ocrData") or {}
        if isinstance(ocr_p, dict):
            p_fields = ocr_p.get("parsed_fields") or {}
            raw_wd = p_fields.get("water_depth_m") or p_fields.get("water_depth") or p_fields.get("wd")
    try:
        water_depth_m = float(str(raw_wd).replace(":", ".").replace("m", "").strip()) if raw_wd is not None else None
    except (ValueError, TypeError):
        water_depth_m = None

    raw_operator = record.get("operator")
    if not raw_operator:
        ocr_p = record.get("ocrData") or {}
        if isinstance(ocr_p, dict):
            p_fields = ocr_p.get("parsed_fields") or {}
            raw_operator = p_fields.get("operator") or p_fields.get("personnel")
    operator_val = raw_operator or "Equinor / ONGC"

    raw_location = record.get("location") or "Offshore Basin"
    latitude, longitude = resolve_coordinates(well_candidate, raw_location, latitude, longitude)

    new_doc = {
        "id": doc_id,
        "slNo": assigned_sl,
        "wellId": well_candidate,
        "location": raw_location,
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
        "ocrData": record.get("ocrData", {}),
        "fileHash": file_hash,
        "latitude": latitude,
        "longitude": longitude,
        "water_depth_m": water_depth_m,
        "operator": operator_val
    }

    # Synchronize caller record so it holds the exact persisted doc ID & serial number
    record["id"] = new_doc["id"]
    record["slNo"] = new_doc["slNo"]
    record["latitude"] = new_doc["latitude"]
    record["longitude"] = new_doc["longitude"]
    record["water_depth_m"] = new_doc["water_depth_m"]
    record["operator"] = new_doc["operator"]
    if is_duplicate:
        record["_already_exists"] = True
        new_doc["_already_exists"] = True
        record["message"] = f"File '{file_name}' has already been added and parsed."
        new_doc["message"] = f"File '{file_name}' has already been added and parsed."

    # 1. Local SQLite persistence
    ocr_json = json.dumps(new_doc["ocrData"])
    with _db_write_lock:
        with _get_sqlite_conn() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO documents 
                (id, slNo, wellId, location, uploadedAt, status, remarks, depth, date, solution, fileType, fileName, fileSize, fileUrl, confidence, ocrData, fileHash, latitude, longitude, water_depth_m, operator, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                new_doc["id"], new_doc["slNo"], new_doc["wellId"], new_doc["location"],
                new_doc["uploadedAt"], new_doc["status"], new_doc["remarks"], new_doc["depth"],
                new_doc["date"], new_doc["solution"], new_doc["fileType"], new_doc["fileName"],
                new_doc["fileSize"], new_doc["fileUrl"], new_doc["confidence"], ocr_json,
                new_doc.get("fileHash"), new_doc.get("latitude"), new_doc.get("longitude"),
                new_doc.get("water_depth_m"), new_doc.get("operator"), time.time()
            ))
            conn.commit()

    # 2. Supabase Cloud persistence (dispatched asynchronously to ensure zero ingestion latency)
    if supabase_client and not _supabase_offline:
        allowed_supabase_cols = {
            "id", "slNo", "wellId", "location", "uploadedAt", "status",
            "remarks", "depth", "date", "solution", "fileType", "fileName",
            "fileSize", "fileUrl", "confidence", "ocrData", "fileHash",
            "filename", "storage_path", "document_type", "checksum",
            "processing_status", "extraction_status", "verification_status",
            "source_metadata", "organization_id"
        }
        supabase_doc = {k: v for k, v in new_doc.items() if k in allowed_supabase_cols}
        
        def _bg_sync_supabase_doc(s_doc):
            try:
                supabase_client.table("documents").upsert(s_doc, on_conflict="id").execute()
            except Exception as sb_err:
                logger.debug(f"Supabase document upsert warning: {sb_err}")

        threading.Thread(target=_bg_sync_supabase_doc, args=(supabase_doc,), daemon=True).start()

    # Register well if valid wellId found
    well_id = (new_doc.get("wellId") or "").strip()
    if well_id and well_id.lower() not in ["unknown well", "unknown", "none", "null"]:
        clean_d = re.sub(r"[^\d.]", "", str(new_doc.get("depth", "3000")))
        try:
            num_depth = float(clean_d) if clean_d else 3000.0
        except ValueError:
            num_depth = 3000.0
        register_or_update_well({
            "well_id": well_id,
            "name": f"Well {well_id}",
            "field": new_doc.get("location") or "Assam / Offshore Basin",
            "operator": operator_val,
            "status": "COMPLETED",
            "current_md": num_depth,
            "tvd": round(num_depth * 0.88, 2),
            "water_depth_m": water_depth_m,
            "latitude": new_doc.get("latitude"),
            "longitude": new_doc.get("longitude"),
            "last_timestamp": new_doc.get("uploadedAt") or new_doc.get("date"),
            "source": "Document OCR"
        })

    return new_doc

def fetch_all_documents() -> List[Dict[str, Any]]:
    """Fetches all indexed telemetry documents from Supabase Cloud with fallback to local SQLite."""
    global _supabase_offline
    docs = []
    
    # 1. Try Supabase cloud fetch first
    if supabase_client and not _supabase_offline:
        try:
            res = supabase_client.table("documents").select("*").order("slNo", desc=False).execute()
            cloud_rows = res.data or []
            if cloud_rows:
                seen_names = set()
                seen_ids = set()
                for d in cloud_rows:
                    f_name = (d.get("fileName") or "").strip().lower()
                    doc_id = d.get("id")
                    if (f_name and f_name in seen_names) or (doc_id and doc_id in seen_ids):
                        continue
                    if f_name:
                        seen_names.add(f_name)
                    if doc_id:
                        seen_ids.add(doc_id)
                    if d.get("ocrData") and isinstance(d["ocrData"], str):
                        try:
                            d["ocrData"] = json.loads(d["ocrData"])
                        except Exception:
                            pass

                    # Extract coordinates if present inside ocrData or resolve via wellId & location
                    ocr_p = (d.get("ocrData") or {}).get("parsed_fields") if isinstance(d.get("ocrData"), dict) else {}
                    raw_lat = d.get("latitude") or (ocr_p.get("latitude") if isinstance(ocr_p, dict) else None)
                    raw_lon = d.get("longitude") or (ocr_p.get("longitude") if isinstance(ocr_p, dict) else None)
                    res_lat, res_lon = resolve_coordinates(d.get("wellId"), d.get("location"), raw_lat, raw_lon)
                    d["latitude"] = res_lat
                    d["longitude"] = res_lon

                    docs.append(d)
                
                # Assign clean sequential numbers
                for idx, doc in enumerate(docs):
                    doc["slNo"] = idx + 1

                # Background sync to local SQLite for offline resilience & fast local search
                try:
                    with _db_write_lock:
                        with _get_sqlite_conn() as conn:
                            for doc in docs:
                                ocr_str = json.dumps(doc.get("ocrData")) if isinstance(doc.get("ocrData"), (dict, list)) else (doc.get("ocrData") or "{}")
                                conn.execute("""
                                    INSERT OR REPLACE INTO documents 
                                    (id, slNo, wellId, location, uploadedAt, status, remarks, depth, date, solution, fileType, fileName, fileSize, fileUrl, confidence, ocrData, fileHash, latitude, longitude, water_depth_m, operator, created_at)
                                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                                """, (
                                    doc.get("id"), doc.get("slNo"), doc.get("wellId"), doc.get("location"),
                                    doc.get("uploadedAt"), doc.get("status"), doc.get("remarks"), doc.get("depth"),
                                    doc.get("date"), doc.get("solution"), doc.get("fileType"), doc.get("fileName"),
                                    doc.get("fileSize"), doc.get("fileUrl"), doc.get("confidence", 0.95), ocr_str,
                                    doc.get("fileHash"), doc.get("latitude"), doc.get("longitude"),
                                    doc.get("water_depth_m"), doc.get("operator"), time.time()
                                ))
                            conn.commit()
                except Exception as sync_err:
                    logger.debug(f"Local SQLite cache sync warning: {sync_err}")

                return docs
        except Exception as e:
            logger.warning(f"Supabase fetch_all_documents failed, falling back to local SQLite: {e}")

    # 2. Fallback to local SQLite
    with _get_sqlite_conn() as conn:
        rows = conn.execute("SELECT * FROM documents ORDER BY slNo ASC, created_at ASC").fetchall()
        seen_names = set()
        seen_ids = set()
        for r in rows:
            d = dict(r)
            f_name = (d.get("fileName") or "").strip().lower()
            doc_id = d.get("id")
            if (f_name and f_name in seen_names) or (doc_id and doc_id in seen_ids):
                continue
            if f_name:
                seen_names.add(f_name)
            if doc_id:
                seen_ids.add(doc_id)
            if d.get("ocrData") and isinstance(d["ocrData"], str):
                try:
                    if isinstance(d["ocrData"], str):
                        d["ocrData"] = json.loads(d["ocrData"])
                except Exception:
                    pass

            ocr_p = (d.get("ocrData") or {}).get("parsed_fields") if isinstance(d.get("ocrData"), dict) else {}
            raw_lat = d.get("latitude") or (ocr_p.get("latitude") if isinstance(ocr_p, dict) else None)
            raw_lon = d.get("longitude") or (ocr_p.get("longitude") if isinstance(ocr_p, dict) else None)
            res_lat, res_lon = resolve_coordinates(d.get("wellId"), d.get("location"), raw_lat, raw_lon)
            d["latitude"] = res_lat
            d["longitude"] = res_lon

            docs.append(d)
        
        # Ensure clean sequential numbering
        for idx, doc in enumerate(docs):
            doc["slNo"] = idx + 1
        return docs

def update_document(doc_id: str, fields: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Updates verified telemetry parameters in local DB and Supabase PostgreSQL."""
    fields = dict(fields)
    if "well_name" in fields and ("wellId" not in fields or not fields.get("wellId")):
        fields["wellId"] = fields["well_name"]
    elif "wellId" in fields and not fields.get("wellId") and "well_name" in fields:
        fields["wellId"] = fields["well_name"]

    if "water_depth" in fields and "water_depth_m" not in fields:
        try:
            fields["water_depth_m"] = float(fields["water_depth"]) if fields["water_depth"] is not None else None
        except Exception:
            pass

    # Update Supabase Cloud
    if supabase_client and not _supabase_offline:
        try:
            allowed_supabase_cols = {
                "id", "slNo", "wellId", "location", "uploadedAt", "status",
                "remarks", "depth", "date", "solution", "fileType", "fileName",
                "fileSize", "fileUrl", "confidence", "ocrData", "fileHash",
                "filename", "storage_path", "document_type", "checksum",
                "processing_status", "extraction_status", "verification_status",
                "source_metadata", "organization_id"
            }
            cloud_update = {k: v for k, v in fields.items() if k in allowed_supabase_cols}
            if cloud_update:
                supabase_client.table("documents").update(cloud_update).eq("id", doc_id).execute()
        except Exception as e:
            logger.warning(f"Supabase update_document failed: {e}")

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
            if doc.get("ocrData") and isinstance(doc["ocrData"], str):
                try:
                    doc["ocrData"] = json.loads(doc["ocrData"])
                except Exception:
                    pass
            w_id = (doc.get("wellId") or "").strip()
            if w_id and w_id.lower() not in ["unknown well", "unknown", "none", "null"]:
                clean_d = re.sub(r"[^\d.]", "", str(doc.get("depth", "3000")))
                try:
                    num_depth = float(clean_d) if clean_d else 3000.0
                except ValueError:
                    num_depth = 3000.0
                
                wd_val = doc.get("water_depth_m")
                if wd_val is None:
                    loc_low = (doc.get("location") or "").lower()
                    if any(k in loc_low for k in ["assam", "baghjan", "moran", "lakwa", "barmer", "cairn", "rajasthan"]):
                        wd_val = 0.0
                    elif any(k in loc_low for k in ["mumbai", "offshore", "kg", "north sea"]):
                        wd_val = 112.0 if "mumbai" in loc_low else 85.0

                register_or_update_well({
                    "well_id": w_id,
                    "name": f"Well {w_id}",
                    "field": doc.get("location") or "Assam / Offshore Basin",
                    "operator": doc.get("operator") or "Oil and Natural Gas Corporation Ltd.",
                    "status": "COMPLETED",
                    "current_md": num_depth,
                    "tvd": round(num_depth * 0.88, 2),
                    "water_depth_m": wd_val,
                    "latitude": doc.get("latitude"),
                    "longitude": doc.get("longitude"),
                    "last_timestamp": doc.get("uploadedAt") or doc.get("date"),
                    "source": "Document OCR"
                })

            if supabase_client and not _supabase_offline:
                try:
                    supabase_client.table("documents").update(fields).eq("id", doc_id).execute()
                except Exception as e:
                    logger.warning(f"Supabase update error: {e}")

            return doc
    return None

def delete_document(doc_id: str) -> bool:
    """Deletes document record from local DB and Supabase PostgreSQL."""
    if supabase_client and not _supabase_offline:
        try:
            supabase_client.table("documents").delete().eq("id", doc_id).execute()
        except Exception as e:
            logger.warning(f"Supabase delete_document error: {e}")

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
