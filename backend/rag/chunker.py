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

            cur_well = str(fields.get("wellId") or fields.get("well_name") or well_id)
            cur_depth = str(fields.get("depth_md") or depth)
            cur_tvd = str(fields.get("depth_tvd") or "N/A")
            cur_date = str(fields.get("report_date") or date)
            cur_status = str(fields.get("status") or status)
            cur_loc = str(fields.get("location") or location)

            # 1. Primary Structured Telemetry Summary Chunk (Header + Key Operational Parameters)
            structured_block = (
                f"--- DOCUMENT METADATA & TELEMETRY SUMMARY ---\n"
                f"Source File: {file_name}\n"
                f"Page: {page_num}\n"
                f"Well ID: {cur_well}\n"
                f"Location / Basin: {cur_loc}\n"
                f"Measured Depth (MD): {cur_depth}\n"
                f"True Vertical Depth (TVD): {cur_tvd}\n"
                f"Kick Off Depth: {fields.get('kick_off_depth') or 'N/A'}\n"
                f"Casing Shoe Depth: {fields.get('casing_shoe_depth') or 'N/A'}\n"
                f"Report Date: {cur_date}\n"
                f"Operational Status: {cur_status}\n"
                f"Standpipe Pressure (SPP): {fields.get('standpipe_pressure') or 'N/A'}\n"
                f"Mud Density / Weight: {fields.get('mud_weight') or 'N/A'}\n"
                f"Mud System / Type: {fields.get('mud_type') or 'N/A'}\n"
                f"Funnel Viscosity: {fields.get('funnel_viscosity') or 'N/A'}\n"
                f"Plastic Viscosity: {fields.get('plastic_viscosity') or 'N/A'}\n"
                f"Yield Point: {fields.get('yield_point') or 'N/A'}\n"
                f"Bit Size & Type: {fields.get('bit_type') or fields.get('bit_number') or 'N/A'}\n"
                f"BHA Assembly: {fields.get('bha_summary') or 'N/A'}\n"
                f"Remarks: {fields.get('remarks') or 'N/A'}\n"
                f"Supervisor Directive: {fields.get('solution') or 'N/A'}\n"
            )
            c1_id = f"{doc_id}_p{page_num}_c1_summary"
            meta1 = {
                "doc_id": doc_id,
                "file_name": file_name,
                "well_id": cur_well,
                "location": cur_loc,
                "depth": cur_depth,
                "date": cur_date,
                "status": cur_status,
                "page_number": int(page_num),
                "document_type": "ddr",
                "section_name": "telemetry_summary"
            }
            chunks.append(DocumentChunk(c1_id, structured_block, meta1))

            # 2. Granular Operational Section Chunks (Hydraulics, Gas, Mud, Casing, BHA, Operations, Losses)
            sections = cls._extract_atomic_sections(raw_page_text)
            for idx, (sec_name, sec_text) in enumerate(sections, 2):
                if not sec_text.strip():
                    continue
                header = (
                    f"--- SOURCE: {file_name} | SECTION: {sec_name.upper()} | WELL: {cur_well} | DEPTH: {cur_depth} ---\n"
                )
                chunk_id = f"{doc_id}_p{page_num}_c{idx}_{sec_name.lower().replace(' ', '_')[:16]}"
                meta_sec = dict(meta1)
                meta_sec["section_name"] = sec_name.lower()
                chunks.append(DocumentChunk(chunk_id, header + sec_text.strip(), meta_sec))

            # 3. Complete Page Text Chunk to guarantee every raw word & heading is searchable
            if raw_page_text.strip():
                c_full_id = f"{doc_id}_p{page_num}_c_fulltext"
                raw_chunk_text = (
                    f"--- SOURCE: {file_name} | PAGE: {page_num} | WELL: {cur_well} | DEPTH: {cur_depth} ---\n"
                    f"{raw_page_text.strip()}"
                )
                meta_full = dict(meta1)
                meta_full["section_name"] = "full_page_content"
                chunks.append(DocumentChunk(c_full_id, raw_chunk_text, meta_full))

        return chunks

    @classmethod
    def _extract_atomic_sections(cls, text: str) -> List[tuple]:
        """
        Splits text into cohesive domain-aware blocks:
        Drilling parameters, Mud report, Mud losses, BHA, Directional surveys, Casing status,
        BOP/HSE, 24-hr operations log, Gas/Pore pressure, and Inventory.
        """
        lines = text.splitlines()
        sections: List[tuple] = []
        current_name = "general_section"
        current_lines: List[str] = []

        # Known section header regex patterns
        section_patterns = [
            (r"^(?:\d+[\.\)]\s*)?(?:DRILLING\s+PARAMETERS|HYDRAULICS|SURFACE\s+PARAMETERS)", "drilling_parameters"),
            (r"^(?:\d+[\.\)]\s*)?(?:MUD\s+LOSS|MUD\s+LOSSES|LOST\s+CIRCULATION|SEEPAGE|LOSSES)", "mud_losses"),
            (r"^(?:\d+[\.\)]\s*)?(?:DRILLING\s+FLUID|MUD\s+REPORT|FLUID\s+PROPERTIES)", "mud_report"),
            (r"^(?:\d+[\.\)]\s*)?(?:DRILL\s+BIT|BOTTOMHOLE\s+ASSEMBLY|BHA|STRING\s+SUMMARY)", "bha_and_drill_string"),
            (r"^(?:\d+[\.\)]\s*)?(?:DEVIATION|DIRECTIONAL\s+SURVEY|TRAJECTORY)", "directional_survey"),
            (r"^(?:\d+[\.\)]\s*)?(?:WELL\s+CASING|CASING\s+STATUS|CASING\s+RECORD)", "casing_status"),
            (r"^(?:\d+[\.\)]\s*)?(?:BOP|WELL\s+CONTROL|HSE|SAFETY)", "bop_well_control_hse"),
            (r"^(?:\d+[\.\)]\s*)?(?:PORE\s+PRESSURE|GAS\s+READINGS|GAS\s+MONITORING)", "gas_and_pore_pressure"),
            (r"^(?:\d+[\.\)]\s*)?(?:24-HOUR\s+OPERATIONS|OPERATIONS|TIME\s+BREAKDOWN|TIME\s+LOG)", "operations_log"),
            (r"^(?:\d+[\.\)]\s*)?(?:MAJOR\s+EQUIPMENT|EQUIPMENT\s+STATUS)", "equipment_status"),
            (r"^(?:\d+[\.\)]\s*)?(?:DOWNTIME|NPT\s+SUMMARY|NPT)", "npt_downtime"),
            (r"^(?:\d+[\.\)]\s*)?(?:FORWARD\s+24-HOUR|FORWARD\s+PLAN)", "forward_plan"),
            (r"^(?:\d+[\.\)]\s*)?(?:SELECTED\s+MATERIALS|INVENTORY)", "inventory_materials"),
            (r"^(?:\d+[\.\)]\s*)?(?:COST\s+SUMMARY|ESTIMATES)", "cost_summary"),
            (r"^(?:\d+[\.\)]\s*)?(?:MANAGEMENT|ENGINEERING\s+REMARKS)", "engineering_remarks"),
        ]

        for line in lines:
            stripped = line.strip()
            if not stripped:
                if current_lines:
                    current_lines.append("")
                continue

            # Check if this line marks the beginning of a recognized drilling section
            matched_sec = None
            for pat, sname in section_patterns:
                if re.search(pat, stripped, re.IGNORECASE):
                    matched_sec = sname
                    break

            if matched_sec:
                if current_lines and any(l.strip() for l in current_lines):
                    sections.append((current_name, "\n".join(current_lines)))
                    current_lines = []
                current_name = matched_sec
                current_lines.append(line)
            else:
                current_lines.append(line)

        if current_lines and any(l.strip() for l in current_lines):
            sections.append((current_name, "\n".join(current_lines)))

        # Fallback if no sections matched
        if not sections and text.strip():
            sections.append(("document_body", text.strip()))

        return sections
