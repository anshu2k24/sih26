import json
import logging
from typing import List, Dict, Any
from backend.supabase_service import (
    insert_document_record,
    fetch_all_documents,
    register_or_update_well,
)
from backend.rag.chunker import StructurePreservingChunker
from backend.rag.hybrid_retriever import HybridRetriever

logger = logging.getLogger(__name__)

SEED_DOCUMENTS: List[Dict[str, Any]] = [
    {
        "id": "doc_w402a_ddr_01",
        "fileName": "DDR_Well_W402A_Daily_Log.pdf",
        "wellId": "W-402-A",
        "well_name": "Well W-402-A",
        "location": "Krishna Godavari Basin (Offshore Block KG-DWN-98/2)",
        "depth": "3450 m",
        "status": "Under Review / Pending Sign-off",
        "date": "2026-09-25",
        "confidence": 0.985,
        "operator": "Oil and Natural Gas Corporation Ltd.",
        "latitude": 16.321,
        "longitude": 82.215,
        "water_depth_m": 420.0,
        "remarks": (
            "Drilled 8-1/2\" hole section from 3380 m to measured depth of 3450 m (TVD 3036 m). "
            "Active mud weight maintained at 1.28 SG (10.7 ppg) using Synthetic Oil-Based Mud (SOBM). "
            "Rheology: Plastic Viscosity (PV) 24 cP, Yield Point (YP) 18 lb/100ft2, Fluid Loss 3.4 mL/30min. "
            "Drilling parameters: SPP 5420 psi, Flow Rate 680 gpm, RPM 120, WOB 18 klbs, Torque 14.5 kft-lbs. "
            "Bit: 8-1/2\" PDC Bit (Smith MDSi813). "
            "Lithology: Hugin sandstone formation with interbedded marine shale, porosity 19-21%. "
            "No gas kicks, no lost circulation reported. "
            "Current Status: Under Review / Pending Sign-off awaiting Tour Pusher log attestation."
        ),
        "solution": "Continue rotary drilling with SOBM at 1.28 SG towards target depth of 3600 m once sign-off is completed.",
        "ocrData": {
            "rawText": (
                "DAILY DRILLING REPORT - WELL W-402-A\n"
                "Well Name: Well W-402-A | Operator: ONGC | Field: KG Basin KG-DWN-98/2\n"
                "Report Date: 2026-09-25 | Current Status: Under Review / Pending Sign-off\n"
                "Measured Depth (MD): 3450 m | True Vertical Depth (TVD): 3036 m\n"
                "Mud Weight: 1.28 SG (10.7 ppg) | Mud Type: Synthetic Oil Based Mud (SOBM)\n"
                "Plastic Viscosity: 24 cP | Yield Point: 18 lb/100ft2 | Gel Strengths: 7/14 lb/100ft2\n"
                "Fluid Loss: 3.4 mL/30min | Sand Content: 0.2% | pH: 9.8\n"
                "Standpipe Pressure (SPP): 5420 psi | Flow Rate: 680 gpm | Rotary Speed: 120 RPM\n"
                "Weight on Bit: 18 klbs | Torque: 14.5 kft-lbs | ROP: 14.2 m/hr\n"
                "Bit Details: 8-1/2\" PDC Bit (Smith MDSi813, SN-88912, Jets 5x14)\n"
                "Geological Formations: Hugin sandstone reservoir, medium grain, porosity 19-21%, strong hydrocarbon shows (C1-C5).\n"
                "Operational Remarks: Operations normal. Drilled from 3380 m to 3450 m MD without incident. "
                "No kicks or losses detected. Hole clean. Status is Under Review / Pending Sign-off pending night tour push attestation."
            ),
            "pages": 1,
            "pageDetails": [
                {
                    "page_number": 1,
                    "raw_text": (
                        "DAILY DRILLING REPORT - WELL W-402-A\n"
                        "Operator: ONGC | Well ID: W-402-A | Basin: KG-DWN-98/2 Offshore\n"
                        "Date: 2026-09-25 | Status: Under Review / Pending Sign-off\n"
                        "Measured Depth (MD): 3450 m | TVD: 3036 m\n"
                        "Mud Weight: 1.28 SG (10.7 ppg) | Mud Type: SOBM\n"
                        "PV: 24 cP | YP: 18 lb/100ft2 | Fluid Loss: 3.4 mL/30min\n"
                        "SPP: 5420 psi | Flow Rate: 680 gpm | RPM: 120 | WOB: 18 klbs\n"
                        "Formation: Hugin Sandstone (porosity 19-21%)\n"
                        "Incidents: None (0 kicks, 0 lost circulation)\n"
                        "Approval: Pending Sign-off by Drilling Superintendent"
                    ),
                    "structured_fields": {
                        "wellId": "W-402-A",
                        "well_name": "Well W-402-A",
                        "depth_md": "3450 m",
                        "depth_tvd": "3036 m",
                        "mud_weight_sg": "1.28 SG",
                        "mud_weight_ppg": "10.7 ppg",
                        "status": "Under Review / Pending Sign-off",
                        "location": "Krishna Godavari Basin (Offshore Block KG-DWN-98/2)",
                        "operator": "Oil and Natural Gas Corporation Ltd.",
                        "report_date": "2026-09-25"
                    }
                }
            ]
        }
    },
    {
        "id": "doc_159f15_ddr_01",
        "fileName": "Equinor_Volve_15_9_F15_DDR.pdf",
        "wellId": "15/9-F-15",
        "well_name": "Well 15/9-F-15",
        "location": "North Sea - Volve Field (Block 15/9)",
        "depth": "3142.3 m",
        "status": "Approved / Active Drilling",
        "date": "2026-09-26",
        "confidence": 0.992,
        "operator": "Equinor Energy AS",
        "latitude": 58.441,
        "longitude": 1.882,
        "water_depth_m": 85.0,
        "remarks": (
            "Well 15/9-F-15 drilling 12-1/4\" section at measured depth 3142.3 m (TVD 2890.1 m). "
            "Active mud weight: 1.30 SG (10.85 ppg) HP-WBM. "
            "Rheology: PV 22 cP, YP 20 lb/100ft2, Fluid Loss 4.1 mL/30min, pH 9.6. "
            "Parameters: SPP 218 bar (3161 psi), Flow Rate 2750 lpm, RPM 140, WOB 140 kN, Torque 18.2 kNm, ROP 18.5 m/hr. "
            "Bit: 12-1/4\" Baker Hughes PDC. "
            "Formations: Sleipner sandstone formation, porosity 22%, permeability 450 mD. "
            "Gas Incident / Remarks: During bottoms-up circulation after tripping, observed transient mud gas peak of 2.1% (baseline 0.4%). "
            "Degasser engaged; shut-in drill pipe pressure (SIDPP) remained 0 psi (no influx). Well controlled dynamically. "
            "Status: Approved and active drilling proceeding normally."
        ),
        "solution": "Continue monitoring degasser and mud returns; circulate bottoms up cleanly before next bit run.",
        "ocrData": {
            "rawText": (
                "VOLVE FIELD DAILY DRILLING REPORT - WELL 15/9-F-15\n"
                "Well: 15/9-F-15 | Operator: Equinor Energy AS | Rig: Maersk Inspirer\n"
                "Report Date: 2026-09-26 | Status: Approved / Active Drilling\n"
                "Current MD: 3142.3 m | Current TVD: 2890.1 m\n"
                "Mud Weight: 1.30 SG (10.85 ppg) | Mud Type: High-Performance Water-Based Mud (HP-WBM)\n"
                "PV: 22 cP | YP: 20 lb/100ft2 | Fluid Loss: 4.1 mL/30min | pH: 9.6\n"
                "Standpipe Pressure: 218 bar (3161 psi) | Flow Rate: 2750 lpm | RPM: 140 | WOB: 140 kN | Torque: 18.2 kNm\n"
                "Lithology & Formations: Sleipner Formation, medium to coarse sandstone with coal stringers. Porosity 22%.\n"
                "Gas Anomalies & Incidents: Transient mud gas peak of 2.1% recorded at 3142 m MD during bottoms-up. "
                "Degasser cleared gas cleanly. Zero shut-in drill pipe pressure (SIDPP 0 psi). No kick confirmed. Hole in good condition."
            ),
            "pages": 1,
            "pageDetails": [
                {
                    "page_number": 1,
                    "raw_text": (
                        "VOLVE FIELD DAILY DRILLING REPORT - WELL 15/9-F-15\n"
                        "Operator: Equinor | Well: 15/9-F-15 | Date: 2026-09-26\n"
                        "Measured Depth: 3142.3 m | TVD: 2890.1 m | Mud Weight: 1.30 SG\n"
                        "Mud Gas Anomaly: 2.1% peak during tripping bottoms-up; SIDPP 0 psi, degasser circulated clean.\n"
                        "Formations: Sleipner Formation sandstone, porosity 22%.\n"
                        "Approval: Approved / Active Drilling"
                    ),
                    "structured_fields": {
                        "wellId": "15/9-F-15",
                        "well_name": "Well 15/9-F-15",
                        "depth_md": "3142.3 m",
                        "depth_tvd": "2890.1 m",
                        "mud_weight_sg": "1.30 SG",
                        "status": "Approved / Active Drilling",
                        "location": "North Sea - Volve Field (Block 15/9)",
                        "operator": "Equinor Energy AS",
                        "report_date": "2026-09-26"
                    }
                }
            ]
        }
    },
    {
        "id": "doc_g108b_ddr_01",
        "fileName": "DDR_Well_G108B_Daily_Report.pdf",
        "wellId": "G-108-B",
        "well_name": "Well G-108-B",
        "location": "Mumbai High North (Offshore Continental Shelf)",
        "depth": "4120 m",
        "status": "Under Review / Pending Sign-off",
        "date": "2026-09-24",
        "confidence": 0.978,
        "operator": "Oil and Natural Gas Corporation Ltd.",
        "latitude": 19.42,
        "longitude": 71.35,
        "water_depth_m": 78.0,
        "remarks": (
            "Well G-108-B reached measured depth of 4120 m (TVD 3745 m). "
            "Mud weight increased to 1.34 SG (11.2 ppg) with barite after encountering pore pressure ramp at 4110 m MD (pore pressure gradient increased to 1.32 SG equivalent). "
            "Mud Type: Saturated salt polymer mud. PV: 26 cP, YP: 21 lb/100ft2, Fluid Loss: 3.0 mL/30min. "
            "Parameters: SPP 4890 psi, Flow Rate 590 gpm, RPM 95, WOB 22 klbs, Torque 16.8 kft-lbs. "
            "Lithology: Basal clastics and fractured limestone basement. "
            "Status: Under Review / Pending Sign-off awaiting superintendent sign-off following 13-3/8\" casing BOP pressure test validation."
        ),
        "solution": "Hold well at 4120 m and complete 13-3/8\" BOP pressure test verification before drilling ahead.",
        "ocrData": {
            "rawText": (
                "MUMBAI HIGH DAILY DRILLING REPORT - WELL G-108-B\n"
                "Well: G-108-B | Operator: ONGC | Region: Mumbai High North\n"
                "Report Date: 2026-09-24 | Status: Under Review / Pending Sign-off\n"
                "Measured Depth (MD): 4120 m | TVD: 3745 m\n"
                "Mud Weight: 1.34 SG (11.2 ppg) | Mud Type: Salt Polymer\n"
                "Pore Pressure Anomaly: Gradient ramp to 1.32 SG eq at 4110 m; mud weight raised to 1.34 SG with barite.\n"
                "Formations: Basal clastics & fractured basement reservoir.\n"
                "Status: Under Review / Pending Sign-off pending BOP inspection and superintendent sign-off."
            ),
            "pages": 1,
            "pageDetails": [
                {
                    "page_number": 1,
                    "raw_text": (
                        "MUMBAI HIGH DAILY REPORT - WELL G-108-B\n"
                        "Well ID: G-108-B | Depth: 4120 m | Mud Weight: 1.34 SG\n"
                        "Pressure Anomaly: Pore pressure ramp at 4110 m (1.32 SG eq); well stabilized with 1.34 SG mud.\n"
                        "Sign-off: Under Review / Pending Sign-off for BOP test validation."
                    ),
                    "structured_fields": {
                        "wellId": "G-108-B",
                        "depth_md": "4120 m",
                        "mud_weight_sg": "1.34 SG",
                        "status": "Under Review / Pending Sign-off",
                        "location": "Mumbai High North",
                        "report_date": "2026-09-24"
                    }
                }
            ]
        }
    },
    {
        "id": "doc_cb22_ddr_01",
        "fileName": "DDR_Well_CB22_Lost_Circulation_Incident.pdf",
        "wellId": "CB-22-North",
        "well_name": "Well CB-22-North",
        "location": "Cambay Basin (Onshore Block CB-ONN-2004/2)",
        "depth": "1950 m",
        "status": "Under Review / Pending Sign-off",
        "date": "2026-09-25",
        "confidence": 0.982,
        "operator": "Oil and Natural Gas Corporation Ltd.",
        "latitude": 22.31,
        "longitude": 72.58,
        "water_depth_m": 0.0,
        "remarks": (
            "Well CB-22-North drilled to measured depth 1950 m (TVD 1820 m). "
            "Mud weight: 1.22 SG (10.2 ppg) bentonite polymer mud. PV: 18 cP, YP: 15 lb/100ft2, Fluid Loss: 5.5 mL/30min. "
            "Lost Circulation Event: At 1940 m MD in fractured Kalol limestone, experienced partial lost circulation of 15 bbl/hr. "
            "Action taken: Mixed and spotted 30 bbl medium calcium carbonate LCM (nut-plug) pill. Loss rate successfully reduced to 0 bbl/hr (cured). "
            "Status: Under Review / Pending Sign-off awaiting reservoir engineer loss zone evaluation and signature."
        ),
        "solution": "Monitor pit volumes closely for 24 hours at 1.22 SG; maintain 20 ppb LCM in active suction tank.",
        "ocrData": {
            "rawText": (
                "CAMBAY BASIN DRILLING REPORT - WELL CB-22-North\n"
                "Well: CB-22-North | Operator: ONGC | Field: Cambay Basin Onshore\n"
                "Report Date: 2026-09-25 | Status: Under Review / Pending Sign-off\n"
                "Measured Depth (MD): 1950 m | TVD: 1820 m | Mud Weight: 1.22 SG\n"
                "Lost Circulation Incident: 15 bbl/hr partial losses encountered at 1940 m in Kalol formation fractures. "
                "Spotted 30 bbl LCM nut-plug pill. Loss cured to 0 bbl/hr.\n"
                "Formations: Kalol Formation siltstones and Tarapur shales.\n"
                "Status: Under Review / Pending Sign-off pending loss zone review."
            ),
            "pages": 1,
            "pageDetails": [
                {
                    "page_number": 1,
                    "raw_text": (
                        "CAMBAY DRILLING REPORT - WELL CB-22-North\n"
                        "Well ID: CB-22-North | Depth: 1950 m | Mud Weight: 1.22 SG\n"
                        "Incident: Partial lost circulation 15 bbl/hr at 1940 m, cured with 30 bbl LCM pill.\n"
                        "Approval: Under Review / Pending Sign-off"
                    ),
                    "structured_fields": {
                        "wellId": "CB-22-North",
                        "depth_md": "1950 m",
                        "mud_weight_sg": "1.22 SG",
                        "status": "Under Review / Pending Sign-off",
                        "location": "Cambay Basin (Onshore Block CB-ONN-2004/2)",
                        "report_date": "2026-09-25"
                    }
                }
            ]
        }
    },
    {
        "id": "doc_fleet_handover_01",
        "fileName": "ORIS_Fleet_Operational_Handover_Status.pdf",
        "wellId": "FLEET-SUMMARY",
        "well_name": "ORIS Fleet Overview",
        "location": "Global Offshore & Onshore Assets",
        "depth": "Various (1950m - 4120m)",
        "status": "Fleet Review",
        "date": "2026-09-26",
        "confidence": 0.999,
        "operator": "ORIS Unified Operations Center",
        "latitude": 18.0,
        "longitude": 75.0,
        "water_depth_m": 120.0,
        "remarks": (
            "ORIS Unified Rig Fleet Operational Status & Handover Summary: "
            "1. Wells currently Under Review / Pending Sign-off: "
            "- Well W-402-A (Depth: 3450 m MD, Mud Weight: 1.28 SG, KG Basin) — Awaiting Tour Pusher mud log attestation. "
            "- Well G-108-B (Depth: 4120 m MD, Mud Weight: 1.34 SG, Mumbai High) — Awaiting superintendent sign-off after 13-3/8\" casing BOP test following pore pressure ramp. "
            "- Well CB-22-North (Depth: 1950 m MD, Mud Weight: 1.22 SG, Cambay) — Awaiting reservoir engineer sign-off following cured 15 bbl/hr lost circulation event. "
            "2. Approved & Active Wells: "
            "- Well 15/9-F-15 (Depth: 3142.3 m MD, Mud Weight: 1.30 SG, Volve Field) — Approved, active drilling, 2.1% mud gas trip peak circulated out safely. "
            "- Well 15/9-F-14 (Depth: 3405 m MD, Mud Weight: 1.26 SG, Volve Field) — Approved, completed reaming operation."
        ),
        "solution": "Expedite Tour Pusher and Superintendent digital sign-offs in the ORIS Reports portal.",
        "ocrData": {
            "rawText": (
                "ORIS FLEET OPERATIONAL STATUS & HANDOVER SUMMARY\n"
                "Report Date: 2026-09-26\n\n"
                "WELLS CURRENTLY UNDER REVIEW / PENDING SIGN-OFF:\n"
                "1. Well W-402-A: Measured Depth 3450 m, Mud Weight 1.28 SG (10.7 ppg). Status: Under Review / Pending Sign-off.\n"
                "2. Well G-108-B: Measured Depth 4120 m, Mud Weight 1.34 SG (11.2 ppg). Status: Under Review / Pending Sign-off.\n"
                "3. Well CB-22-North: Measured Depth 1950 m, Mud Weight 1.22 SG (10.2 ppg). Status: Under Review / Pending Sign-off.\n\n"
                "APPROVED & ACTIVE DRILLING WELLS:\n"
                "1. Well 15/9-F-15: Measured Depth 3142.3 m, Mud Weight 1.30 SG. Status: Approved / Active Drilling. Gas kick/anomaly: 2.1% mud gas peak cleared with degasser, SIDPP 0 psi.\n"
                "2. Well 15/9-F-14: Measured Depth 3405 m, Mud Weight 1.26 SG. Status: Approved.\n\n"
                "SAFETY & OPERATIONAL INCIDENTS SUMMARY:\n"
                "- Lost Circulation: Well CB-22-North experienced 15 bbl/hr loss at 1940 m, cured with 30 bbl LCM nut-plug pill.\n"
                "- Gas Anomaly: Well 15/9-F-15 had transient 2.1% mud gas peak at 3142 m MD, SIDPP 0 psi, safely vented through mud gas separator.\n"
                "- Pressure Ramp: Well G-108-B had 1.32 SG equivalent pore pressure ramp at 4110 m, mud weight weighted to 1.34 SG with barite."
            ),
            "pages": 1,
            "pageDetails": [
                {
                    "page_number": 1,
                    "raw_text": (
                        "ORIS FLEET OPERATIONAL SUMMARY - 2026-09-26\n"
                        "Wells Pending Sign-Off / Under Review:\n"
                        "- Well W-402-A: MD 3450 m, Mud Weight 1.28 SG\n"
                        "- Well G-108-B: MD 4120 m, Mud Weight 1.34 SG\n"
                        "- Well CB-22-North: MD 1950 m, Mud Weight 1.22 SG\n"
                        "Approved Wells:\n"
                        "- Well 15/9-F-15: MD 3142.3 m, Mud Weight 1.30 SG\n"
                        "- Well 15/9-F-14: MD 3405 m, Mud Weight 1.26 SG\n"
                        "Incidents: CB-22-North 15 bbl/hr lost circulation cured with LCM pill; 15/9-F-15 2.1% mud gas peak."
                    ),
                    "structured_fields": {
                        "wellId": "FLEET-SUMMARY",
                        "status": "Review",
                        "report_date": "2026-09-26"
                    }
                }
            ]
        }
    }
]

def seed_initial_rag_documents(force: bool = False) -> int:
    """
    Seeds initial operational DDR documents into SQLite and indexes them into ChromaDB + BM25.
    Ensures the RAG Telemetry Assistant can answer questions about depths, mud weights,
    formations, pending reviews, and incidents immediately.
    """
    retriever = HybridRetriever.get_instance()
    current_count = retriever.vector_store.count()
    if not force and current_count >= 5:
        logger.info(f"RAG vector store already contains {current_count} chunks. Skipping seeding.")
        return current_count

    logger.info("Seeding initial operational drilling documents and RAG vector store...")
    indexed_chunk_count = 0

    for doc in SEED_DOCUMENTS:
        try:
            persisted = insert_document_record(doc)
            chunks = StructurePreservingChunker.chunk_document(persisted)
            retriever.index_chunks(chunks)
            indexed_chunk_count += len(chunks)

            # Register well in well list if valid well ID
            well_id = doc.get("wellId")
            if well_id and well_id != "FLEET-SUMMARY":
                clean_depth = 3000.0
                try:
                    clean_depth = float(str(doc.get("depth", "")).replace("m", "").strip())
                except ValueError:
                    pass
                register_or_update_well({
                    "well_id": well_id,
                    "name": doc.get("well_name") or f"Well {well_id}",
                    "field": doc.get("location"),
                    "operator": doc.get("operator", "ORIS Drilling"),
                    "status": "UNDER_REVIEW" if "Under Review" in doc.get("status", "") else "DRILLING",
                    "current_md": clean_depth,
                    "tvd": round(clean_depth * 0.88, 2),
                    "water_depth_m": doc.get("water_depth_m", 100.0),
                    "latitude": doc.get("latitude"),
                    "longitude": doc.get("longitude"),
                    "source": "Initial Operational Seed",
                    "last_timestamp": doc.get("date")
                })
        except Exception as e:
            logger.error(f"Error seeding document {doc.get('id')}: {e}")

    logger.info(f"Successfully seeded {len(SEED_DOCUMENTS)} documents ({indexed_chunk_count} chunks) into ChromaDB & BM25.")
    return retriever.vector_store.count()
