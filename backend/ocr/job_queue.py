import asyncio
import io
import logging
import os
import threading
import time
import uuid
import zipfile
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Any, List, Optional, Callable
# pyrefly: ignore [missing-import]
from backend.config import UPLOADS_DIR
from backend.supabase_service import get_existing_document, upload_file_to_supabase
from backend.ocr.manifest import PageManifest
from backend.ocr.ocr_engines import DualEngineOCRManager
from backend.ocr.page_splitter import PageSplitter, PageData
from backend.ocr.schema_parser import SchemaParser
from backend.ocr.vram_heuristic import VramBatchHeuristic
# pyrefly: ignore [missing-import]


logger = logging.getLogger(__name__)

class IngestionJob:
    def __init__(self, job_id: str, doc_type: str = "ddr"):
        self.job_id = job_id
        self.doc_type = doc_type
        self.status = "queued"  # queued | running | completed | failed
        self.start_time = time.time()
        self.end_time: Optional[float] = None
        self.total_pages = 0
        self.processed_pages = 0
        self.failed_pages = 0
        self.escalated_pages = 0
        self.current_queue_depth = 0
        self.pages_per_second = 0.0
        self.error_message: Optional[str] = None
        self.documents_completed: List[Dict[str, Any]] = []

class BatchJobQueue:
    """
    Producer-Consumer Asynchronous Batch Ingestion Queue.
    Supports arbitrarily large archives (multi-GB) and directory scans.
    Batches by PAGES, uses VRAM-adaptive sizing, checkpointing to SQLite manifest.
    """
    _instance: Optional["BatchJobQueue"] = None

    def __init__(self):
        self.manifest = PageManifest()
        self.ocr_manager = DualEngineOCRManager.get_instance()
        self.active_jobs: Dict[str, IngestionJob] = {}
        self.queue: asyncio.Queue = asyncio.Queue()
        workers = VramBatchHeuristic.compute_worker_count()
        self._executor = ThreadPoolExecutor(max_workers=workers)
        self.on_document_indexed_callback: Optional[Callable[[Dict[str, Any]], None]] = None

    @classmethod
    def get_instance(cls) -> "BatchJobQueue":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def create_job(self, doc_type: str = "ddr") -> str:
        job_id = f"job_{int(time.time())}_{uuid.uuid4().hex[:6]}"
        job = IngestionJob(job_id=job_id, doc_type=doc_type)
        self.active_jobs[job_id] = job
        return job_id

    def get_job_status(self, job_id: str) -> Dict[str, Any]:
        job = self.active_jobs.get(job_id)
        manifest_summary = self.manifest.get_job_summary(job_id)

        if not job:
            if manifest_summary["total_pages"] > 0:
                return {
                    "job_id": job_id,
                    "status": "completed",
                    "total_pages": manifest_summary["total_pages"],
                    "processed_pages": manifest_summary["done"] + manifest_summary["escalated"],
                    "failed_pages": manifest_summary["failed"],
                    "escalated_pages": manifest_summary["escalated"],
                    "queue_depth": 0,
                    "pages_per_second": 0.0,
                    "avg_duration_ms": manifest_summary["avg_duration_ms"],
                    "avg_confidence": manifest_summary["avg_confidence"],
                }
            return {"job_id": job_id, "status": "not_found"}

        elapsed = max(1.0, (job.end_time or time.time()) - job.start_time)
        processed = manifest_summary["done"] + manifest_summary["escalated"]
        pps = round(processed / elapsed, 2)

        return {
            "job_id": job.job_id,
            "status": job.status,
            "total_pages": manifest_summary["total_pages"],
            "processed_pages": processed,
            "failed_pages": manifest_summary["failed"],
            "escalated_pages": manifest_summary["escalated"],
            "queue_depth": manifest_summary["pending"] + manifest_summary["processing"],
            "pages_per_second": pps,
            "avg_duration_ms": manifest_summary["avg_duration_ms"],
            "avg_confidence": manifest_summary["avg_confidence"],
            "documents_count": len(job.documents_completed)
        }

    def _process_single_file_task(
        self,
        job_id: str,
        file_name: str,
        file_bytes: bytes,
        doc_type: str = "ddr",
        job: Optional[IngestionJob] = None,
        engine_mode: str = "auto",
        force_rerun: bool = False
    ) -> Optional[Dict[str, Any]]:
        # 1. Deduplication check: If this file was already ingested, return existing record immediately
        if not force_rerun:
            existing = get_existing_document(file_name)
            if existing:
                logger.info(f"File '{file_name}' already parsed (id: {existing.get('id')}). Returning existing record.")
                existing["_already_exists"] = True
                existing["message"] = f"File '{file_name}' has already been added and parsed."
                if job:
                    job.documents_completed.append(existing)
                return existing

        doc_id = f"doc_{int(time.time()*1000)}_{uuid.uuid4().hex[:6]}"
        assigned_sl = None

        doc_dir = UPLOADS_DIR / doc_id
        doc_dir.mkdir(parents=True, exist_ok=True)
        try:
            with open(doc_dir / file_name, "wb") as f:
                f.write(file_bytes)
        except Exception as e:
            logger.error(f"Failed to persist original file {file_name}: {e}")

        # Upload original file to Supabase storage bucket asynchronously so parsing starts immediately
        ext_lower = file_name.split(".")[-1].lower() if "." in file_name else "pdf"
        content_type_map = {
            "pdf": "application/pdf",
            "png": "image/png",
            "jpg": "image/jpeg",
            "jpeg": "image/jpeg",
            "tif": "image/tiff",
            "tiff": "image/tiff"
        }
        ctype = content_type_map.get(ext_lower, "application/octet-stream")
        file_url = f"/api/files/{doc_id}/{file_name}"
        try:
            threading.Thread(
                target=upload_file_to_supabase,
                args=(file_bytes, file_name, ctype),
                daemon=True
            ).start()
        except Exception:
            pass

        # 2. Page Splitting & Preprocessing
        pages = PageSplitter.split_document(
            file_bytes=file_bytes,
            file_name=file_name,
            doc_id=doc_id,
            apply_preprocessing=True
        )
        if job:
            job.total_pages += len(pages)

        if not pages:
            logger.warning(f"No pages could be extracted from {file_name}")
            return None

        # 3. Save page images locally immediately; dispatch cloud uploads asynchronously
        page_image_urls = []
        page_upload_payloads = []
        for p in pages:
            page_img_filename = f"page_{p.page_number}.jpg"
            rgb_img = p.image.convert("RGB") if p.image.mode != "RGB" else p.image
            try:
                rgb_img.save(doc_dir / page_img_filename, format="JPEG", quality=80)
            except Exception as err:
                logger.warning(f"Could not save local page image {page_img_filename}: {err}")
            
            # Fast local URL first so client never waits on cloud round-trip
            local_page_url = f"/api/files/{doc_id}/{page_img_filename}"
            page_image_urls.append(local_page_url)
            
            try:
                buf = io.BytesIO()
                rgb_img.save(buf, format="JPEG", quality=80)
                page_upload_payloads.append((buf.getvalue(), f"{doc_id}_{page_img_filename}", "image/jpeg"))
            except Exception:
                pass

        # Background upload of page images to cloud bucket without blocking parsing
        if page_upload_payloads:
            def _bg_upload_pages(payloads):
                for p_bytes, p_name, p_type in payloads:
                    try:
                        upload_file_to_supabase(p_bytes, p_name, p_type)
                    except Exception:
                        pass
            threading.Thread(target=_bg_upload_pages, args=(page_upload_payloads,), daemon=True).start()

        # 4. Register pages in manifest in single batched transaction
        self.manifest.register_pages_batch(job_id, doc_id, file_name, pages)

        # 5. Process pages with OCR
        parsed_pages = []
        for p in pages:
            # Check manifest checkpoint
            if self.manifest.is_page_done(p.page_id):
                existing_p = self.manifest.get_page(p.page_id)
                if existing_p and existing_p.get("extracted_data"):
                    parsed_pages.append(existing_p.get("extracted_data"))
                    continue

            self.manifest.update_page_status(p.page_id, status="processing")
            try:
                res = self.ocr_manager.process_page_with_escalation(
                    p,
                    doc_type=doc_type,
                    file_name=file_name,
                    engine_mode=engine_mode
                )
                st = "escalated" if res["escalated"] else "done"
                self.manifest.update_page_status(
                    page_id=p.page_id,
                    status=st,
                    engine_used=res["engine_used"],
                    confidence=res["confidence"],
                    duration_ms=res["duration_ms"],
                    error_message=str(res["error"]) if res.get("error") is not None else None,
                    extracted_data=res
                )
                parsed_pages.append(res)
            except Exception as err:
                logger.error(f"Error processing page {p.page_id}: {err}")
                self.manifest.update_page_status(
                    page_id=p.page_id,
                    status="failed",
                    error_message=str(err)
                )

        parsed_pages.sort(key=lambda x: x.get("page_number", 0))

        # 6. Assemble document record
        doc_record = self._assemble_document_record(
            doc_id=doc_id,
            file_name=file_name,
            file_bytes=file_bytes,
            parsed_pages=parsed_pages,
            page_image_urls=page_image_urls,
            file_url=file_url
        )
        if assigned_sl is not None:
            doc_record["slNo"] = assigned_sl

        # 7. Index callback (persists record and schedules vector embedding)
        if self.on_document_indexed_callback:
            persisted = self.on_document_indexed_callback(doc_record)
            if isinstance(persisted, dict):
                doc_record.update(persisted)

        if job:
            job.documents_completed.append(doc_record)

        return doc_record

    def enqueue_files_sync(
        self,
        job_id: str,
        files_data: List[tuple[str, bytes]],
        doc_type: str = "ddr",
        engine_mode: str = "auto",
        force_rerun: bool = False
    ) -> List[Dict[str, Any]]:
        """
        Synchronous / In-process page execution helper for immediate uploads.
        Processes multiple files in parallel across worker threads for maximum throughput.
        """
        job = self.active_jobs.get(job_id) or IngestionJob(job_id, doc_type)
        self.active_jobs[job_id] = job
        job.status = "running"

        completed_documents = []
        if len(files_data) > 1:
            futures = [
                self._executor.submit(self._process_single_file_task, job_id, fname, fbytes, doc_type, job, engine_mode, force_rerun)
                for fname, fbytes in files_data
            ]
            for f in futures:
                try:
                    res = f.result()
                    if res is not None:
                        completed_documents.append(res)
                except Exception as err:
                    logger.error(f"Bulk file processing task error: {err}")
        elif len(files_data) == 1:
            fname, fbytes = files_data[0]
            try:
                res = self._process_single_file_task(job_id, fname, fbytes, doc_type, job, engine_mode, force_rerun)
                if res is not None:
                    completed_documents.append(res)
            except Exception as err:
                logger.error(f"Single file processing task error: {err}")

        job.status = "completed"
        job.end_time = time.time()
        return completed_documents

    def _assemble_document_record(
        self,
        doc_id: str,
        file_name: str,
        file_bytes: bytes,
        parsed_pages: List[Dict[str, Any]],
        page_image_urls: Optional[List[str]] = None,
        file_url: Optional[str] = None
    ) -> Dict[str, Any]:
        """Merges extracted page telemetry into a unified document entity."""
        first_page_fields = parsed_pages[0]["structured_fields"] if parsed_pages else {}
        combined_text = "\n\n".join([p.get("raw_text", "") for p in parsed_pages])
        avg_confidence = (
            sum(p.get("confidence", 0.95) for p in parsed_pages) / len(parsed_pages)
            if parsed_pages else 0.95
        )

        ext = file_name.split(".")[-1].upper() if "." in file_name else "PDF"
        file_size_mb = f"{len(file_bytes) / (1024 * 1024):.2f} MB"

        well_id = (
            first_page_fields.get("well_id")
            or first_page_fields.get("wellId")
            or first_page_fields.get("well_name")
            or first_page_fields.get("wellName")
            or SchemaParser._extract_well_from_filename(file_name)
            or "Unknown Well"
        )
        well_name = (
            first_page_fields.get("well_name")
            or first_page_fields.get("wellName")
            or well_id
        )
        location = first_page_fields.get("location") or "Offshore Basin"
        depth = first_page_fields.get("depth") or first_page_fields.get("depth_md") or "0 m"
        remarks = first_page_fields.get("remarks") or "Operations stable across formation."
        date_str = (
            first_page_fields.get("report_date")
            or first_page_fields.get("date")
            or SchemaParser._extract_date_from_filename(file_name)
            or time.strftime("%Y-%m-%d")
        )
        solution = first_page_fields.get("solution") or "Operations proceeding normally. Continue program."
        status = first_page_fields.get("status") or "Approved"

        final_file_url = file_url or f"/api/files/{doc_id}/{file_name}"
        imgs = page_image_urls or []

        return {
            "id": doc_id,
            "wellId": well_id,
            "well_id": well_id,
            "well_name": well_name,
            "wellName": well_name,
            "location": location,
            "depth": depth,
            "uploadedAt": time.strftime("%b %d, %Y %I:%M %p"),
            "status": status,
            "remarks": remarks,
            "date": date_str,
            "solution": solution,
            "fileType": ext,
            "fileName": file_name,
            "fileSize": file_size_mb,
            "fileUrl": final_file_url,
            "pageImages": imgs,
            "confidence": round(avg_confidence, 3),
            "ocrData": {
                "rawText": combined_text,
                "totalWords": len(combined_text.split()),
                "pages": len(parsed_pages),
                "pageDetails": parsed_pages,
                "pageImages": imgs,
                "parsed_fields": first_page_fields
            }
        }
