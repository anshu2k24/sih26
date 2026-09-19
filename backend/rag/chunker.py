import json
import re
from typing import List, Dict, Any

class DocumentChunk:
    def __init__(
        self,
        chunk_id: str,
        text: str,
        metadata: Dict[str, Any]
    ):
        self.chunk_id = chunk_id
        self.text = text
        self.metadata = metadata

    def to_dict(self) -> Dict[str, Any]:
        return {
            "chunk_id": self.chunk_id,
            "text": self.text,
            "metadata": self.metadata
        }

class StructurePreservingChunker:
    """
    Chunks document content while strictly preserving:
    1. Table rows and headers (markdown table rows stay atomic)
    2. Key-value field blocks (e.g., mud weight, depth, bit number)
    3. Document and section-level provenance metadata on every single chunk
    """

    @classmethod
    def chunk_document(
        cls,
        doc_record: Dict[str, Any],
        max_chunk_chars: int = 1000
    ) -> List[DocumentChunk]:
        doc_id = doc_record.get("id", "doc")
        file_name = doc_record.get("fileName", "document.pdf")
        well_id = doc_record.get("wellId", "UNKNOWN-WELL")
        location = doc_record.get("location", "")
        depth = doc_record.get("depth", "")
        date = doc_record.get("date", "")
        status = doc_record.get("status", "")
        ocr_data = doc_record.get("ocrData", {})
        page_details = ocr_data.get("pageDetails", [])

        chunks: List[DocumentChunk] = []

        if not page_details:
            # Fallback if rawText only
            raw_text = ocr_data.get("rawText") or doc_record.get("remarks", "")
            chunk_text = (
                f"[DOCUMENT: {file_name} | WELL: {well_id} | DEPTH: {depth} | DATE: {date}]\n"
                f"{raw_text}"
            )
            meta = {
                "doc_id": doc_id,
                "file_name": file_name,
                "well_id": well_id,
                "location": location,
                "depth": depth,
                "date": date,
                "status": status,
                "page_number": 1,
                "document_type": "ddr",
                "section_name": "full_document"
            }
            chunks.append(DocumentChunk(f"{doc_id}_p1_c1", chunk_text, meta))
            return chunks

        for page in page_details:
            page_num = page.get("page_number", 1)
            fields = page.get("structured_fields", {})
            raw_page_text = page.get("raw_text", "")

            # 1. Primary Structured Telemetry Summary Chunk (Header + Key Parameters)
            structured_block = (
                f"--- DOCUMENT METADATA ---\n"
                f"Source File: {file_name}\n"
                f"Page: {page_num}\n"
                f"Well ID: {fields.get('wellId') or well_id}\n"
                f"Location: {fields.get('location') or location}\n"
                f"Measured Depth: {fields.get('depth_md') or depth}\n"
                f"True Vertical Depth: {fields.get('depth_tvd') or 'N/A'}\n"
                f"Report Date: {fields.get('report_date') or date}\n"
                f"Operational Status: {fields.get('status') or status}\n"
                f"Mud Density/Weight: {fields.get('mud_weight') or 'N/A'}\n"
                f"Mud System: {fields.get('mud_type') or 'N/A'}\n"
                f"Bit Run: {fields.get('bit_number') or 'N/A'} ({fields.get('bit_type') or 'N/A'})\n"
                f"Key Personnel: {fields.get('personnel') or 'N/A'}\n"
                f"Remarks: {fields.get('remarks') or 'N/A'}\n"
                f"Supervisor Directive: {fields.get('solution') or 'N/A'}\n"
            )
            c1_id = f"{doc_id}_p{page_num}_c1_summary"
            meta1 = {
                "doc_id": doc_id,
                "file_name": file_name,
                "well_id": str(fields.get("wellId") or well_id),
                "location": str(fields.get("location") or location),
                "depth": str(fields.get("depth_md") or depth),
                "date": str(fields.get("report_date") or date),
                "status": str(fields.get("status") or status),
                "page_number": int(page_num),
                "document_type": "ddr",
                "section_name": "telemetry_summary"
            }
            chunks.append(DocumentChunk(c1_id, structured_block, meta1))

            # 2. Table and Time Log / Remarks Chunks
            sections = cls._extract_atomic_sections(raw_page_text)
            for idx, sec in enumerate(sections, 2):
                if not sec.strip():
                    continue
                header = (
                    f"--- SOURCE: {file_name} | PAGE {page_num} | WELL: {well_id} ---\n"
                )
                chunk_id = f"{doc_id}_p{page_num}_c{idx}"
                meta_sec = dict(meta1)
                meta_sec["section_name"] = "table_or_log"
                chunks.append(DocumentChunk(chunk_id, header + sec.strip(), meta_sec))

        return chunks

    @classmethod
    def _extract_atomic_sections(cls, text: str) -> List[str]:
        """
        Splits text into cohesive blocks while keeping markdown tables intact.
        """
        lines = text.splitlines()
        sections: List[str] = []
        current_block: List[str] = []
        in_table = False

        for line in lines:
            stripped = line.strip()
            # Detect markdown table row
            is_table_row = stripped.startswith("|") and stripped.endswith("|")

            if is_table_row:
                in_table = True
                current_block.append(line)
            else:
                if in_table:
                    # End of table block
                    in_table = False
                    if current_block:
                        sections.append("\n".join(current_block))
                        current_block = []

                if stripped.startswith("###") or stripped.startswith("---") or stripped.startswith("RECORD"):
                    if current_block:
                        sections.append("\n".join(current_block))
                        current_block = []
                current_block.append(line)

        if current_block:
            sections.append("\n".join(current_block))

        return sections
