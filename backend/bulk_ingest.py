#!/usr/bin/env python3
"""
ORIS CLI Bulk Document Ingestion Runner.
Accepts an input folder or archive containing PDFs/images and processes them
in resumable, page-level batches using the VRAM-adaptive dual-engine OCR pipeline.
"""

import argparse
import os
import sys
import time
import zipfile
from pathlib import Path

# Add project root to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.ocr.job_queue import BatchJobQueue
from backend.ocr.manifest import PageManifest
from backend.ocr.vram_heuristic import VramBatchHeuristic
from backend.rag.chunker import StructurePreservingChunker
from backend.rag.hybrid_retriever import HybridRetriever
from backend.supabase_service import insert_document_record

def main():
    parser = argparse.ArgumentParser(
        description="ORIS Bulk Document Ingestion Pipeline (VRAM-Adaptive, Page-Batched, Resumable)"
    )
    parser.add_argument(
        "--input", "-i", required=True,
        help="Path to directory or ZIP archive containing documents (PDFs, JPG, PNG, TIFF)"
    )
    parser.add_argument(
        "--type", "-t", default="ddr",
        help="Document schema type (default: ddr)"
    )
    parser.add_argument(
        "--batch-size", "-b", type=int, default=None,
        help="Manual page batch size override (default: auto-detected from GPU VRAM)"
    )

    args = parser.parse_args()
    input_path = Path(args.input)

    if not input_path.exists():
        print(f"Error: Input path '{input_path}' does not exist.", flush=True)
        print("Tip: You can pass a folder like 'sample_documents' or provide the path to your own PDFs or ZIP archive.", flush=True)
        sys.exit(1)

    vram_info = VramBatchHeuristic.get_system_vram_info()
    detected_batch_size = args.batch_size or VramBatchHeuristic.compute_batch_size()

    print("=" * 70, flush=True)
    print("ORIS DIGITAL DOCUMENTATION - BULK INGESTION PIPELINE", flush=True)
    print("=" * 70, flush=True)
    print(f"Hardware Device: {vram_info['device_name']}", flush=True)
    print(f"Total VRAM: {vram_info['total_vram_gb']} GB | Free VRAM: {vram_info['free_vram_gb']} GB", flush=True)
    print(f"Configured Page Batch Size: {detected_batch_size}", flush=True)
    print(f"Document Schema: {args.type.upper()}", flush=True)
    print("-" * 70, flush=True)

    # Collect files
    file_tuples = []
    valid_exts = {".pdf", ".jpg", ".jpeg", ".png", ".tiff", ".tif"}

    if input_path.is_file() and input_path.suffix.lower() == ".zip":
        print(f"Unpacking ZIP archive: {input_path.name}...", flush=True)
        with zipfile.ZipFile(input_path, "r") as z:
            for name in z.namelist():
                if any(name.lower().endswith(ext) for ext in valid_exts) and not name.startswith("__MACOSX"):
                    clean = name.split("/")[-1]
                    if clean:
                        file_tuples.append((clean, z.read(name)))
    elif input_path.is_dir():
        for root, _, files in os.walk(input_path):
            for file in files:
                if any(file.lower().endswith(ext) for ext in valid_exts):
                    p = Path(root) / file
                    file_tuples.append((file, p.read_bytes()))
    elif input_path.is_file():
        file_tuples.append((input_path.name, input_path.read_bytes()))

    if not file_tuples:
        print("No valid documents (PDF, JPG, PNG, TIFF) found.", flush=True)
        sys.exit(0)

    print(f"Found {len(file_tuples)} document files to ingest.", flush=True)
    
    # Initialize pipeline
    job_queue = BatchJobQueue.get_instance()
    hybrid_retriever = HybridRetriever.get_instance()
    
    def on_doc_completed(doc):
        chunks = StructurePreservingChunker.chunk_document(doc)
        hybrid_retriever.index_chunks(chunks)
        insert_document_record(doc)
        print(f"  [INDEXED] {doc['fileName']} (Well: {doc['wellId']} | Depth: {doc['depth']}) -> {len(chunks)} chunks", flush=True)

    job_queue.on_document_indexed_callback = on_doc_completed

    job_id = job_queue.create_job(doc_type=args.type)
    print(f"Started Ingestion Job: {job_id}", flush=True)
    t0 = time.time()

    completed_docs = job_queue.enqueue_files_sync(job_id=job_id, files_data=file_tuples, doc_type=args.type)
    elapsed = time.time() - t0

    status = job_queue.get_job_status(job_id)
    print("=" * 70, flush=True)
    print("BATCH INGESTION COMPLETE", flush=True)
    print("=" * 70, flush=True)
    print(f"Documents Ingested: {len(completed_docs)}", flush=True)
    print(f"Total Pages Processed: {status['processed_pages']}", flush=True)
    print(f"Pages Escalated to GOT-OCR 2.0: {status['escalated_pages']}", flush=True)
    print(f"Pages Failed: {status['failed_pages']}", flush=True)
    print(f"Elapsed Time: {elapsed:.2f} s ({status['pages_per_second']} pages/sec)", flush=True)
    print(f"Total Vector Chunks Indexed in ChromaDB: {hybrid_retriever.vector_store.count()}", flush=True)
    print("=" * 70, flush=True)

if __name__ == "__main__":
    main()
