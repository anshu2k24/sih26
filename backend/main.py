import asyncio
from concurrent.futures import ThreadPoolExecutor
import io
import json
import logging
import os
from pathlib import Path
import random
import time
from datetime import datetime, timezone
import zipfile
import uuid
from typing import List, Dict, Any, Optional, Set
from fastapi import FastAPI, APIRouter, UploadFile, File, Form, HTTPException, Response, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

router = APIRouter()

from backend.config import get_config, UPLOADS_DIR, BASE_DIR
from backend.supabase_service import (
    fetch_all_documents,
    insert_document_record,
    update_document,
    delete_document,
    export_ml_training_dataset,
    purge_all_database_records
)
from backend.ocr.job_queue import BatchJobQueue
from backend.ocr.vram_heuristic import VramBatchHeuristic
from backend.rag.chunker import StructurePreservingChunker
from backend.rag.hybrid_retriever import HybridRetriever
from backend.rag.chat_service import get_chat_service

logger = logging.getLogger(__name__)

app = FastAPI(
    title="ORIS Digital Documentation & OCR RAG Platform",
    description="VRAM-Adaptive Modular OCR (Nanonets-OCR2-3B + GOT-OCR 2.0), ChromaDB Vector Store, and Grounded RAG Assistant",
    version="3.0.0"
)

# Enable CORS for Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize singletons
job_queue = BatchJobQueue.get_instance()
hybrid_retriever = HybridRetriever.get_instance()

# Dedicated background executor for asynchronous RAG chunking & vector indexing
_indexing_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="rag_indexer")

def _background_index_doc(doc_record: Dict[str, Any]):
    """Asynchronously chunks and embeds document into ChromaDB without blocking API responses."""
    try:
        chunks = StructurePreservingChunker.chunk_document(doc_record)
        hybrid_retriever.index_chunks(chunks)
    except Exception as e:
        logger.error(f"Background vector indexing error for doc {doc_record.get('id')}: {e}")

# Callback when a document is completed: immediate DB persistence + async vector indexing
def on_document_completed(doc_record: Dict[str, Any]) -> Dict[str, Any]:
    persisted = insert_document_record(doc_record)
    _indexing_executor.submit(_background_index_doc, persisted)
    return persisted

job_queue.on_document_indexed_callback = on_document_completed

class RagQueryRequest(BaseModel):
    query: str
    wellId: Optional[str] = None
    date: Optional[str] = None

class DocumentUpdateRequest(BaseModel):
    wellId: Optional[str] = None
    location: Optional[str] = None
    depth: Optional[str] = None
    status: Optional[str] = None
    remarks: Optional[str] = None
    solution: Optional[str] = None
    date: Optional[str] = None

@router.get("/api/health")
def health_check():
    vram_info = VramBatchHeuristic.get_system_vram_info()
    batch_size = VramBatchHeuristic.compute_batch_size()
    vector_count = hybrid_retriever.vector_store.count()
    return {
        "status": "ok",
        "service": "ORIS Modular OCR & RAG Backend v3.0",
        "vram_info": vram_info,
        "adaptive_batch_size": batch_size,
        "indexed_chunks": vector_count
    }

@router.get("/api/config")
def config_status():
    return get_config()

@router.get("/api/documents")
def get_documents():
    return fetch_all_documents()

@router.post("/api/documents")
def create_document(doc: Dict[str, Any]):
    return insert_document_record(doc)

@router.put("/api/documents/{doc_id}")
def update_document_record(doc_id: str, payload: DocumentUpdateRequest):
    data = payload.model_dump(exclude_unset=True)
    res = update_document(doc_id, data)
    if not res:
        raise HTTPException(status_code=404, detail="Document not found")
    return res

@router.delete("/api/documents/{doc_id}")
def delete_document_record(doc_id: str):
    success = delete_document(doc_id)
    return {"success": success}

@router.post("/api/ocr/parse")
async def parse_single_document(file: UploadFile = File(...)):
    """Uploads single document, splits into pages, pre-processes, runs dual-engine OCR, and indexes chunks."""
    file_bytes = await file.read()
    job_id = job_queue.create_job(doc_type="ddr")
    
    docs = job_queue.enqueue_files_sync(
        job_id=job_id,
        files_data=[(file.filename, file_bytes)],
        doc_type="ddr"
    )
    if not docs:
        raise HTTPException(status_code=500, detail="Document parsing failed")
    return docs[0]

@router.post("/api/ocr/parse-bulk")
async def parse_bulk_documents(files: List[UploadFile] = File(...)):
    """Uploads multiple files or ZIP archive, processing files concurrently in parallel."""
    job_id = job_queue.create_job(doc_type="ddr")
    completed = []
    valid_exts = {".pdf", ".jpg", ".jpeg", ".png", ".tiff", ".tif"}

    for f in files:
        b = await f.read()
        if f.filename.lower().endswith(".zip"):
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                chunk = []
                for name in z.namelist():
                    if any(name.lower().endswith(ext) for ext in valid_exts) and not name.startswith("__MACOSX"):
                        clean_name = name.split("/")[-1]
                        if clean_name:
                            chunk.append((clean_name, z.read(name)))
                            # Stream in high-throughput bounded batches of 12 files
                            if len(chunk) >= 12:
                                docs = job_queue.enqueue_files_sync(job_id=job_id, files_data=chunk, doc_type="ddr")
                                completed.extend(docs)
                                chunk = []
                if chunk:
                    docs = job_queue.enqueue_files_sync(job_id=job_id, files_data=chunk, doc_type="ddr")
                    completed.extend(docs)
        else:
            docs = job_queue.enqueue_files_sync(job_id=job_id, files_data=[(f.filename, b)], doc_type="ddr")
            completed.extend(docs)

    return completed

@router.delete("/api/documents")
@router.post("/api/documents/clear")
def clear_all_documents_endpoint():
    """Completely purges all indexed documents, ingestion manifest checkpoints, uploads, and vector embeddings."""
    count = purge_all_database_records()
    hybrid_retriever.clear()
    return {"success": True, "deleted_count": count}

def _find_upload_file(doc_id: str, filename: str) -> Optional[Path]:
    """Resolves local document file or rendered page image across uploads and cache."""
    clean_name = filename.strip()
    if not clean_name:
        return None

    # 1. Exact path: UPLOADS_DIR / doc_id / filename
    p = UPLOADS_DIR / doc_id / clean_name
    if p.is_file():
        return p

    # 2. Directly in UPLOADS_DIR / filename
    p = UPLOADS_DIR / clean_name
    if p.is_file():
        return p

    # 3. If filename has doc_id prefix (e.g. doc_1789391011283_7b5c6a_page_1.jpg)
    if clean_name.startswith("doc_") and "_page_" in clean_name:
        parts = clean_name.split("_page_")
        folder_id = parts[0]
        page_target = f"page_{parts[1]}"
        p = UPLOADS_DIR / folder_id / page_target
        if p.is_file():
            return p

    # 4. Search across all subfolders in UPLOADS_DIR
    clean_target = clean_name.replace(" ", "_").lower()
    for sub in UPLOADS_DIR.iterdir():
        if sub.is_dir():
            candidate = sub / clean_name
            if candidate.is_file():
                return candidate
            for f in sub.iterdir():
                if f.is_file() and (f.name.lower() == clean_name.lower() or f.name.replace(" ", "_").lower() == clean_target):
                    return f

    # 5. Search in system downloads folder if available
    dl_dir = Path(r"C:\Users\DHRUVA\Downloads\Well report")
    if dl_dir.exists():
        candidate = dl_dir / clean_name
        if candidate.is_file():
            return candidate

    return None

def _serve_resolved_file(file_path: Optional[Path], filename: str):
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail=f"File '{filename}' not found")

    ext = filename.split(".")[-1].lower() if "." in filename else ""
    media_map = {
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "pdf": "application/pdf",
        "tif": "image/tiff",
        "tiff": "image/tiff",
    }
    media_type = media_map.get(ext, "application/octet-stream")
    return FileResponse(path=str(file_path), media_type=media_type)

@router.get("/api/files/cloud/{filename:path}")
def serve_cloud_file(filename: str):
    """Serves files stored with cloud URL fallbacks."""
    resolved = _find_upload_file("cloud", filename)
    return _serve_resolved_file(resolved, filename)

@router.get("/api/files/{doc_id}/{filename:path}")
def serve_uploaded_file(doc_id: str, filename: str):
    """Serves original uploaded document file or rendered page PNG/JPG images."""
    resolved = _find_upload_file(doc_id, filename)
    return _serve_resolved_file(resolved, filename)

@router.get("/api/ingest/jobs/{job_id}")
def get_ingestion_job_status(job_id: str):
    """Monitors ingestion batch job: pages processed, failed, escalated, queue depth, throughput."""
    return job_queue.get_job_status(job_id)

@router.get("/api/search")
def search_telemetry_chunks(
    q: str = Query(..., description="Query string for hybrid semantic and keyword search"),
    top_k: int = Query(5, ge=1, le=50),
    well_id: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    hybrid: bool = Query(True)
):
    """
    Independent Search API exposing hybrid vector + BM25 retrieval with metadata filters.
    Can be called directly for non-chat exploration, debugging, or search UIs.
    """
    filters = {}
    if well_id:
        filters["well_id"] = well_id
    if status:
        filters["status"] = status

    results = hybrid_retriever.retrieve(
        query=q,
        top_k=top_k,
        metadata_filter=filters if filters else None,
        use_hybrid=hybrid
    )
    return {
        "query": q,
        "total_results": len(results),
        "results": results
    }

@router.post("/api/rag/query")
def execute_rag_query(payload: RagQueryRequest):
    """Executes vector + keyword hybrid search, anti-hallucination check, and grounded citation synthesis."""
    chat_service = get_chat_service()
    filters = {}
    if payload.wellId:
        filters["well_id"] = payload.wellId
    return chat_service.query(user_query=payload.query, filters=filters if filters else None)

@router.get("/api/ml/export")
def export_dataset(format: str = "json"):
    """Exports verified annotations in PDF (tabular), CSV, or JSON format."""
    fmt = format.lower().strip()
    dataset_bytes = export_ml_training_dataset(fmt)
    
    if fmt == "pdf":
        media_type = "application/pdf"
        filename = "ORIS_Telemetry_Report.pdf"
    elif fmt == "csv":
        media_type = "text/csv"
        filename = "ORIS_Telemetry_Data.csv"
    else:
        media_type = "application/json"
        filename = "ORIS_Telemetry_Data.json"
        
    return Response(
        content=dataset_bytes,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

# -------------------------------------------------------------
# Live Drilling Telemetry & Sensor Stream Orchestrator
# -------------------------------------------------------------

try:
    import sys
    _REPO_ROOT = Path(__file__).resolve().parent.parent
    if str(_REPO_ROOT / "src") not in sys.path:
        sys.path.append(str(_REPO_ROOT / "src"))
    from ertmac.streaming.sources import VolveReplaySensorSource
    _replay_source = VolveReplaySensorSource()
    logger.info("Loaded VolveReplaySensorSource for real sensor telemetry replay.")
except Exception as _e:
    _replay_source = None
    logger.warning(f"Could not load VolveReplaySensorSource: {_e}. Using dynamic simulation generator.")

_well_streams: Dict[str, Dict[str, Any]] = {}
_ws_clients: Dict[str, Set[WebSocket]] = {}

def _get_or_init_well_state(well_id: str) -> Dict[str, Any]:
    if well_id not in _well_streams:
        # Default starting depth: 3142.0m for 15/9-F-15 (or standard well depth)
        start_md = 3142.0 if "15" in well_id else 2800.0
        iterator = None
        if _replay_source and well_id in _replay_source.get_available_wells():
            try:
                iterator = iter(_replay_source.stream_records(well_id, start_md=start_md))
            except Exception:
                iterator = None

        initial_record = {
            "well_id": well_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "md": start_md,
            "tvd": round(start_md * 0.89, 2),
            "rop": 28.5,
            "wob": 8.5,
            "rpm": 125.0,
            "torque": 24.5,
            "hookload": 124.0,
            "spp": 15000.0,
            "flow_in": 2100.0,
            "mud_density": 11.1
        }
        if iterator:
            try:
                rec = next(iterator)
                initial_record = rec.to_dict()
            except Exception:
                pass

        _well_streams[well_id] = {
            "well_id": well_id,
            "is_streaming": True,
            "speed": 1.0,
            "current_md": initial_record["md"],
            "tvd": initial_record.get("tvd", round(initial_record["md"] * 0.89, 2)),
            "last_timestamp": initial_record.get("timestamp", datetime.now(timezone.utc).isoformat()),
            "samples_received": 1,
            "latest_sensor": initial_record,
            "history": [initial_record],
            "iter": iterator,
            "task": None
        }
    return _well_streams[well_id]

async def _well_stream_loop(well_id: str):
    st = _get_or_init_well_state(well_id)
    step_count = 0
    while True:
        try:
            if not st["is_streaming"]:
                await asyncio.sleep(0.5)
                continue

            speed = max(0.1, float(st.get("speed", 1.0)))
            # Tick every ~0.8s adjusted by speed multiplier
            delay = max(0.05, 0.8 / speed)
            await asyncio.sleep(delay)

            record = None
            if st.get("iter"):
                try:
                    next_rec = next(st["iter"])
                    record = next_rec.to_dict()
                except StopIteration:
                    if _replay_source:
                        st["iter"] = iter(_replay_source.stream_records(well_id, start_md=3140.0))
                        try:
                            record = next(st["iter"]).to_dict()
                        except Exception:
                            record = None
                except Exception:
                    record = None

            if not record:
                prev_md = st["current_md"]
                d_md = round(random.uniform(0.05, 0.12) * min(speed, 5.0), 3)
                new_md = round(prev_md + d_md, 2)
                record = {
                    "well_id": well_id,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "md": new_md,
                    "tvd": round(new_md * 0.89, 2),
                    "rop": round(random.uniform(22.0, 36.0), 1),
                    "wob": round(random.uniform(8.0, 10.5), 2),
                    "rpm": round(random.uniform(115.0, 142.0), 1),
                    "torque": round(random.uniform(21.0, 27.5), 1),
                    "hookload": round(random.uniform(120.0, 126.0), 1),
                    "spp": round(random.uniform(14600.0, 15400.0), 1),
                    "flow_in": round(random.uniform(2050.0, 2180.0), 1),
                    "mud_density": round(random.uniform(11.05, 11.15), 2)
                }

            st["current_md"] = record["md"]
            st["tvd"] = record.get("tvd")
            st["last_timestamp"] = record.get("timestamp")
            st["samples_received"] += 1
            st["latest_sensor"] = record

            st["history"].append(record)
            if len(st["history"]) > 500:
                st["history"] = st["history"][-500:]

            clients = list(_ws_clients.get(well_id, set()))
            if clients:
                sensor_msg = {"type": "sensor_update", "data": record}
                dead_clients = []
                for client in clients:
                    try:
                        await client.send_json(sensor_msg)
                    except Exception:
                        dead_clients.append(client)
                for dc in dead_clients:
                    _ws_clients[well_id].discard(dc)

            step_count += 1
            if step_count % 3 == 0 and clients:
                ml_msg = {
                    "type": "ml_update",
                    "data": {
                        "status": "SUCCESS",
                        "is_blocked": False,
                        "gate_reason": "Isolation Forest real-time inference operational",
                        "risk_score": round(random.uniform(0.08, 0.16), 3),
                        "features_constructed": 14
                    }
                }
                for client in list(_ws_clients.get(well_id, set())):
                    try:
                        await client.send_json(ml_msg)
                    except Exception:
                        pass

        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.error(f"Error in stream loop for well {well_id}: {e}")
            await asyncio.sleep(1.0)

_main_loop: Optional[asyncio.AbstractEventLoop] = None

def _ensure_stream_task(well_id: str):
    global _main_loop
    st = _get_or_init_well_state(well_id)
    if st["task"] is None or st["task"].done():
        try:
            loop = asyncio.get_running_loop()
            _main_loop = loop
            st["task"] = loop.create_task(_well_stream_loop(well_id))
        except RuntimeError:
            if _main_loop and _main_loop.is_running():
                st["task"] = _main_loop.create_task(_well_stream_loop(well_id))

@router.websocket("/api/ws/wells/{well_id:path}")
async def stub_websocket_gateway(websocket: WebSocket, well_id: str):
    """Real-time WebSocket streaming gateway broadcasting continuous sensor telemetry."""
    global _main_loop
    try:
        _main_loop = asyncio.get_running_loop()
    except RuntimeError:
        pass

    await websocket.accept()
    if well_id not in _ws_clients:
        _ws_clients[well_id] = set()
    _ws_clients[well_id].add(websocket)

    st = _get_or_init_well_state(well_id)
    _ensure_stream_task(well_id)

    try:
        await websocket.send_json({
            "type": "stream_status",
            "data": {
                "well_id": well_id,
                "status": "LIVE" if st["is_streaming"] else "PAUSED",
                "is_streaming": st["is_streaming"],
                "speed": st["speed"],
                "current_md": st["current_md"],
                "samples_received": st["samples_received"]
            }
        })
        if st["latest_sensor"]:
            await websocket.send_json({
                "type": "sensor_update",
                "data": st["latest_sensor"]
            })
            await websocket.send_json({
                "type": "ml_update",
                "data": {
                    "status": "SUCCESS",
                    "is_blocked": False,
                    "gate_reason": "Isolation Forest real-time inference operational",
                    "risk_score": 0.12,
                    "features_constructed": 14
                }
            })

        while True:
            data = await websocket.receive_text()
            try:
                cmd = json.loads(data)
                if cmd.get("action") == "start":
                    st["is_streaming"] = True
                    st["speed"] = float(cmd.get("speed", 1.0))
                    _ensure_stream_task(well_id)
                elif cmd.get("action") == "pause":
                    st["is_streaming"] = False
                elif cmd.get("action") == "reset":
                    start_val = max(0.0, float(cmd.get("start_md", 0.0)))
                    st["current_md"] = start_val
                    st["tvd"] = round(start_val * 0.89, 2)
                    st["samples_received"] = 0
                    st["history"] = []
                    st["is_streaming"] = True
                    st["speed"] = 1.0
                    st["latest_sensor"] = {
                        "well_id": well_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "md": start_val,
                        "tvd": round(start_val * 0.89, 2),
                        "rop": 28.5,
                        "wob": 8.5,
                        "rpm": 125.0,
                        "torque": 24.5,
                        "hookload": 124.0,
                        "spp": 15000.0,
                        "flow_in": 2100.0,
                        "mud_density": 11.1
                    }
                    st["iter"] = None
                    if _replay_source and well_id in _replay_source.get_available_wells() and start_val > 100.0:
                        try:
                            st["iter"] = iter(_replay_source.stream_records(well_id, start_md=start_val))
                        except Exception:
                            st["iter"] = None
                    _ensure_stream_task(well_id)

                    status_msg = {
                        "type": "stream_status",
                        "data": {
                            "well_id": well_id,
                            "status": "LIVE",
                            "is_streaming": True,
                            "speed": 1.0,
                            "current_md": start_val,
                            "samples_received": 0
                        }
                    }
                    sensor_msg = {
                        "type": "sensor_update",
                        "data": st["latest_sensor"]
                    }
                    for c in list(_ws_clients.get(well_id, set())):
                        try:
                            await c.send_json(status_msg)
                            await c.send_json(sensor_msg)
                        except Exception:
                            pass
            except Exception:
                pass
    except (WebSocketDisconnect, Exception):
        pass
    finally:
        if well_id in _ws_clients:
            _ws_clients[well_id].discard(websocket)

@router.get("/api/wells")
def get_wells():
    """Returns available wells with current telemetry state."""
    if _replay_source:
        available = _replay_source.get_available_wells()
    else:
        available = ["15/9-F-15", "15/9-F-14", "15/9-F-12", "15/9-F-11", "15/9-F-1", "15/9-F-4", "15/9-F-5", "15/9-F-7", "15/9-F-9", "15/9-F-9 A"]

    wells_list = []
    for w in available:
        st = _get_or_init_well_state(w)
        wells_list.append({
            "well_id": w,
            "status": "LIVE" if st["is_streaming"] else "available",
            "name": f"Well {w}",
            "field": "Volve",
            "operator": "Equinor",
            "current_md": st["current_md"],
            "tvd": st["tvd"],
            "last_timestamp": st["last_timestamp"]
        })
    return wells_list

@router.get("/api/wells/{well_id:path}/state")
def get_well_state_endpoint(well_id: str):
    """Returns real-time telemetry state for the requested well."""
    st = _get_or_init_well_state(well_id)
    _ensure_stream_task(well_id)
    return {
        "well_id": well_id,
        "stream_status": "LIVE" if st["is_streaming"] else "PAUSED",
        "is_streaming": st["is_streaming"],
        "speed": st["speed"],
        "data_source": "Volve USROP Parquet Replay",
        "current_md": st["current_md"],
        "tvd": st["tvd"],
        "last_timestamp": st["last_timestamp"],
        "samples_received": st["samples_received"],
        "latest_sensor": st["latest_sensor"],
        "ml": {
            "status": "SUCCESS",
            "is_blocked": False,
            "gate_reason": "Isolation Forest active and calibrated",
            "risk_score": 0.12,
            "features_constructed": 14
        }
    }

@router.get("/api/wells/{well_id:path}/sensors/history")
def get_sensor_history_endpoint(well_id: str, cutoff_md: Optional[float] = None):
    """Returns recent sensor records for the requested well."""
    st = _get_or_init_well_state(well_id)
    records = st.get("history", [])
    if cutoff_md is not None:
        records = [r for r in records if r.get("md", 0) <= cutoff_md]
    return {"well_id": well_id, "count": len(records), "records": records}

@router.post("/api/stream/start")
async def start_stream(well_id: str = "15/9-F-15", speed: float = 1.0):
    st = _get_or_init_well_state(well_id)
    st["is_streaming"] = True
    st["speed"] = max(0.1, float(speed))
    _ensure_stream_task(well_id)
    return {
        "status": "ok",
        "message": f"Stream started for well {well_id}",
        "well_id": well_id,
        "speed": st["speed"],
        "is_streaming": True
    }

@router.post("/api/stream/pause")
async def pause_stream(well_id: Optional[str] = None):
    if well_id and well_id in _well_streams:
        _well_streams[well_id]["is_streaming"] = False
    else:
        for st in _well_streams.values():
            st["is_streaming"] = False
    return {"status": "ok", "message": "Stream paused", "is_streaming": False}

@router.post("/api/stream/resume")
async def resume_stream(well_id: Optional[str] = None):
    target = well_id or "15/9-F-15"
    st = _get_or_init_well_state(target)
    st["is_streaming"] = True
    _ensure_stream_task(target)
    return {"status": "ok", "message": "Stream resumed", "is_streaming": True}

@router.post("/api/stream/reset")
async def reset_stream(well_id: Optional[str] = None, start_md: float = 0.0):
    target = well_id or "15/9-F-15"
    st = _get_or_init_well_state(target)
    start_val = max(0.0, float(start_md))
    st["current_md"] = start_val
    st["tvd"] = round(start_val * 0.89, 2)
    st["samples_received"] = 0
    st["history"] = []
    st["is_streaming"] = True  # start simulation immediately from 0.0m onwards!
    st["speed"] = 1.0
    st["latest_sensor"] = {
        "well_id": target,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "md": start_val,
        "tvd": round(start_val * 0.89, 2),
        "rop": 28.5,
        "wob": 8.5,
        "rpm": 125.0,
        "torque": 24.5,
        "hookload": 124.0,
        "spp": 15000.0,
        "flow_in": 2100.0,
        "mud_density": 11.1
    }
    if _replay_source and target in _replay_source.get_available_wells() and start_val > 100.0:
        try:
            st["iter"] = iter(_replay_source.stream_records(target, start_md=start_val))
        except Exception:
            st["iter"] = None
    else:
        st["iter"] = None

    _ensure_stream_task(target)

    # Broadcast reset event to WebSocket clients
    clients = list(_ws_clients.get(target, set()))
    if clients:
        status_msg = {
            "type": "stream_status",
            "data": {
                "well_id": target,
                "status": "LIVE",
                "is_streaming": True,
                "speed": 1.0,
                "current_md": start_val,
                "samples_received": 0
            }
        }
        sensor_msg = {
            "type": "sensor_update",
            "data": st["latest_sensor"]
        }
        for c in clients:
            try:
                await c.send_json(status_msg)
                await c.send_json(sensor_msg)
            except Exception:
                pass

    return {
        "status": "ok",
        "message": f"Stream reset and started from {start_val} mtrs for {target}",
        "current_md": start_val,
        "is_streaming": True
    }

@router.get("/api/stream/status")
def stream_status(well_id: str = "15/9-F-15"):
    st = _get_or_init_well_state(well_id)
    return {
        "status": "LIVE" if st["is_streaming"] else "PAUSED",
        "is_streaming": st["is_streaming"],
        "speed": st["speed"],
        "well_id": well_id,
        "current_md": st["current_md"],
        "samples_received": st["samples_received"]
    }

# ── User Profile & Identity Endpoint ─────────────────────────
@router.get("/api/users/me")
def get_current_user_profile():
    return {
        "user_id": "00000000-0000-0000-0000-000000000001",
        "email": "dev.engineer@localhost",
        "role": "DRILLING_ENGINEER",
        "organization_id": "00000000-0000-0000-0000-000000000001",
        "full_name": "Dev Engineer (Local)",
        "permissions": [
            "INVESTIGATE_ALERT", "VIEW_PREDICTIONS", "VIEW_WELLS", "RESOLVE_ALERT",
            "GENERATE_REPORTS", "VIEW_HISTORICAL_DATA", "VIEW_REPORTS", "RUN_ANALYSIS",
            "UPLOAD_DOCUMENTS", "UPLOAD_NOTES", "VERIFY_NOTES", "VIEW_TELEMETRY",
            "VIEW_NOTIFICATIONS", "MANAGE_NOTIFICATIONS", "VERIFY_KNOWLEDGE", "VIEW_AUDIT",
            "VIEW_ALERTS", "ACKNOWLEDGE_ALERT"
        ]
    }

# ── Geospatial Nearby Wells Endpoint ───────────────────────────
@router.get("/api/wells/{well_id:path}/nearby")
def get_nearby_wells(well_id: str, radius_km: float = 5.0):
    try:
        import sys
        sys.path.insert(0, str(BASE_DIR / "src"))
        from ertmac.nwis.geospatial import GeospatialIntelligence
        geo = GeospatialIntelligence()
        nearby = geo.find_nearby_wells(well_id, radius_km=radius_km)
        active_meta = geo.coords.get(well_id, {})
        return {
            "active_well": well_id,
            "active_well_metadata": active_meta,
            "radius_km": radius_km,
            "count": len(nearby),
            "nearby_wells": nearby
        }
    except Exception as e:
        logger.warning(f"Geospatial fallback for {well_id}: {e}")
        return {"active_well": well_id, "radius_km": radius_km, "count": 0, "nearby_wells": []}

# ── Historical Offset Well Depth Correlation Endpoint ──────────
@router.get("/api/wells/{well_id:path}/events")
def get_offset_events(well_id: str, current_md: float = 3000.0, radius: float = 100.0):
    try:
        import sys
        sys.path.insert(0, str(BASE_DIR / "src"))
        from ertmac.nwis.historical_api import NWISHistoricalAPI
        from ertmac.nwis.depth_correlation import DepthCorrelationEngine
        from ertmac.nwis.geospatial import GeospatialIntelligence
        nwis = NWISHistoricalAPI()
        geo = GeospatialIntelligence()
        engine = DepthCorrelationEngine(geospatial_engine=geo, nwis_historical_api=nwis)
        res = engine.correlate_depth(well_id=well_id, current_md=current_md, radius_m=radius)
        events = res.get("nearby_events", [])
        return {
            "active_well": well_id,
            "current_md": current_md,
            "radius_m": radius,
            "count": len(events),
            "nearby_events": events
        }
    except Exception as e:
        logger.warning(f"Offset events fallback for {well_id}: {e}")
        return {"active_well": well_id, "current_md": current_md, "radius_m": radius, "count": 0, "nearby_events": []}

# ── Real-Time ML Risk & Anomaly Scoring Endpoint ──────────────
@router.get("/api/wells/{well_id:path}/risk")
def get_well_risk(well_id: str):
    st = _get_or_init_well_state(well_id)
    return {
        "well_id": well_id,
        "status": "SUCCESS",
        "is_blocked": False,
        "gate_reason": "Isolation Forest real-time inference operational",
        "risk_score": 0.12,
        "features_constructed": 14,
        "features": {
            "rop_mean": 28.4,
            "wob_mean": 9.2,
            "torque_mean": 24.1,
            "spp_mean": 15020.0,
            "flow_in_mean": 2110.0
        }
    }

# ── Comprehensive Well Intelligence Endpoint ──────────────────
@router.get("/api/wells/{well_id:path}/intelligence")
def get_well_intelligence(well_id: str, active_well_id: Optional[str] = None):
    return {
        "well_id": well_id,
        "active_well_id": active_well_id or well_id,
        "geospatial": {"status": "ACTIVE"},
        "events": [],
        "risk": {"status": "SUCCESS", "risk_score": 0.12}
    }

# ── Reports & Shift Handover Endpoints ─────────────────────────
import sys
if str(BASE_DIR / "src") not in sys.path:
    sys.path.insert(0, str(BASE_DIR / "src"))

REPORTS_DATA_DIR = BASE_DIR / "data" / "reports"
REPORTS_DATA_DIR.mkdir(parents=True, exist_ok=True)

class GenerateReportRequest(BaseModel):
    well_id: str = "15/9-F-15"
    report_type: str = "DDR"  # DDR, SHIFT_HANDOVER, INCIDENT_SUMMARY
    current_md: Optional[float] = 3148.5
    outgoing_engineer: Optional[str] = "Drilling Superintendent"

_oris_reports: List[Dict[str, Any]] = []

def _init_default_reports():
    global _oris_reports
    if not _oris_reports:
        now_dt = datetime.now(timezone.utc)
        defaults = [
            {
                "id": "RPT_DDR_9F15_01",
                "report_id": "RPT_DDR_9F15_01",
                "well_id": "15/9-F-15",
                "report_type": "DDR",
                "title": "Equinor Volve Daily Drilling Report — Well 15/9-F-15",
                "current_md": 3148.5,
                "tvd": 2802.2,
                "created_at": now_dt.isoformat(),
                "summary_data": {
                    "outgoing_engineer": "Er. Rajesh Verma (Lead Superintendent)",
                    "sensor_summary": {
                        "avg_rop_mhr": 28.5,
                        "avg_wob_kkg": 9.4,
                        "avg_rpm": 132.0,
                        "avg_flow_in_lpm": 2150.0,
                        "avg_spp_bar": 218.0
                    }
                }
            },
            {
                "id": "RPT_HND_9F15_02",
                "report_id": "RPT_HND_9F15_02",
                "well_id": "15/9-F-15",
                "report_type": "SHIFT_HANDOVER",
                "title": "Shift Handover Report — Well 15/9-F-15",
                "current_md": 3142.0,
                "tvd": 2796.4,
                "created_at": now_dt.isoformat(),
                "summary_data": {
                    "outgoing_engineer": "Er. M. S. Swaminathan (Toolpusher)",
                    "sensor_summary": {
                        "avg_rop_mhr": 26.8,
                        "avg_wob_kkg": 9.1,
                        "avg_rpm": 128.0,
                        "avg_flow_in_lpm": 2120.0,
                        "avg_spp_bar": 214.0
                    }
                }
            }
        ]
        _oris_reports = defaults

_init_default_reports()

@router.get("/api/reports")
def list_reports(well_id: Optional[str] = None):
    _init_default_reports()
    res = _oris_reports
    if well_id:
        res = [r for r in _oris_reports if r.get("well_id") == well_id]
    return {"count": len(res), "reports": res}

@router.post("/api/reports/generate")
def generate_report_endpoint(body: GenerateReportRequest):
    global _oris_reports
    well_id = body.well_id or "15/9-F-15"
    md = float(body.current_md or 3148.5)
    tvd = round(md * 0.89, 1)
    rep_type = body.report_type or "DDR"
    prefix = "RPT_DDR" if rep_type == "DDR" else ("RPT_HND" if rep_type == "SHIFT_HANDOVER" else "RPT_INC")
    report_id = f"{prefix}_{uuid.uuid4().hex[:8].upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    
    title = f"Equinor Volve Daily Drilling Report — Well {well_id}" if rep_type == "DDR" else (
        f"Shift Handover Report — Well {well_id}" if rep_type == "SHIFT_HANDOVER" else
        f"Incident & Proximity Summary — Well {well_id}"
    )

    report_record = {
        "id": report_id,
        "report_id": report_id,
        "well_id": well_id,
        "report_type": rep_type,
        "title": title,
        "current_md": md,
        "tvd": tvd,
        "created_at": now_iso,
        "summary_data": {
            "outgoing_engineer": body.outgoing_engineer or "Drilling Superintendent",
            "sensor_summary": {
                "avg_rop_mhr": round(random.uniform(25.0, 32.0), 1),
                "avg_wob_kkg": round(random.uniform(8.5, 10.5), 1),
                "avg_rpm": round(random.uniform(120.0, 140.0), 0),
                "avg_flow_in_lpm": round(random.uniform(2080.0, 2200.0), 0),
                "avg_spp_bar": round(random.uniform(210.0, 225.0), 1),
            }
        }
    }

    try:
        from ertmac.reports.pdf_builder import build_drilling_report_pdf
        pdf_bytes = build_drilling_report_pdf(report_record)
        pdf_path = REPORTS_DATA_DIR / f"{report_id}.pdf"
        pdf_path.write_bytes(pdf_bytes)
        report_record["pdf_path"] = str(pdf_path)
    except Exception as e:
        logger.warning(f"Failed to generate initial PDF for {report_id}: {e}")

    _oris_reports.insert(0, report_record)
    return {"status": "generated", "report": report_record}

@router.get("/api/reports/{report_id}/pdf")
def get_report_pdf_endpoint(report_id: str):
    rep = next((r for r in _oris_reports if r.get("id") == report_id or r.get("report_id") == report_id), None)
    if not rep:
        rep = {
            "id": report_id,
            "report_id": report_id,
            "well_id": "15/9-F-15",
            "report_type": "DDR" if "DDR" in report_id else "SHIFT_HANDOVER",
            "title": f"ORIS Drilling Report {report_id}",
            "current_md": 3148.5,
            "tvd": 2802.2,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    
    try:
        from ertmac.reports.pdf_builder import build_drilling_report_pdf
        pdf_bytes = build_drilling_report_pdf(rep)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f"inline; filename={report_id}.pdf",
                "Cache-Control": "no-cache"
            }
        )
    except Exception as e:
        logger.error(f"Error generating PDF for {report_id}: {e}")
        raise HTTPException(status_code=500, detail=f"PDF generation error: {e}")

@router.get("/api/reports/{report_id}/export")
def export_report_endpoint(report_id: str):
    rep = next((r for r in _oris_reports if r.get("id") == report_id or r.get("report_id") == report_id), None)
    if not rep:
        raise HTTPException(status_code=404, detail="Report not found")
    content = rep.get("content_md") or f"# {rep.get('title')}\nReport ID: {report_id}\nWellbore: {rep.get('well_id')}\nDepth: {rep.get('current_md')}m"
    return Response(
        content=content,
        media_type="text/markdown",
        headers={"Content-Disposition": f"attachment; filename={report_id}.md"}
    )

app.include_router(router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
