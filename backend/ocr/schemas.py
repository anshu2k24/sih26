import json
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field

# DDR Schema definition
DDR_SCHEMA = {
    "document_type": "ddr",
    "name": "Daily Drilling Report",
    "fields": {
        "well_id": {
            "type": "string",
            "description": "Well identifier or ID number (e.g., 15/9-F-7, BH-302, W-402-A)",
            "aliases": ["well id", "well identifier", "well no", "well #", "well code", "uwi", "api number"]
        },
        "well_name": {
            "type": "string",
            "description": "Well name or well designation (e.g., Moran South B-24, Dibrugarh-North A-17)",
            "aliases": ["well name", "name of well", "field well", "well", "rig name"]
        },
        "report_date": {
            "type": "string",
            "description": "Date of daily drilling report (YYYY-MM-DD)",
            "aliases": ["date", "log date", "report date"]
        },
        "depth_md": {
            "type": "string",
            "description": "Measured Total Depth with units (e.g., 3450 m, 11318 ft)",
            "aliases": ["measured depth", "current total depth", "depth", "md"]
        },
        "depth_tvd": {
            "type": "string",
            "description": "True Vertical Depth with units (e.g., 3100 m, 10170 ft)",
            "aliases": ["true vertical depth", "tvd"]
        },
        "water_depth": {
            "type": "string",
            "description": "Water depth in meters or feet (e.g., 112.00 m, 85 m, 340 ft)",
            "aliases": ["water depth", "wd", "sea depth", "seabed depth", "depth to seabed", "bathymetry", "water depth (m)", "air gap", "mudline"]
        },
        "mud_weight": {
            "type": "string",
            "description": "Drilling mud density / mud weight (e.g., 1.35 SG, 11.2 ppg)",
            "aliases": ["mud density", "fluid weight", "mud wt"]
        },
        "mud_type": {
            "type": "string",
            "description": "Mud system type (e.g., Water-Based Mud, Synthetic OBM, KCL-Polymer)",
            "aliases": ["drilling fluid type", "fluid system"]
        },
        "bit_number": {
            "type": "string",
            "description": "Drilling bit run number (e.g., Bit #3, Run 4)",
            "aliases": ["bit run", "bit no"]
        },
        "bit_type": {
            "type": "string",
            "description": "Bit diameter, make, and type (e.g., 8-1/2 in PDC, Tricone Insert)",
            "aliases": ["bit size", "bit description"]
        },
        "personnel": {
            "type": "string",
            "description": "Key onsite personnel, rig supervisor, toolpusher, mud engineer",
            "aliases": ["crew", "supervisor", "operator", "drilling superintendent"]
        },
        "time_log": {
            "type": "array",
            "description": "24-hour operations breakdown with time interval and activity description",
            "aliases": ["operations summary", "time breakdown", "drilling hours", "activity log"]
        },
        "remarks": {
            "type": "string",
            "description": "Daily operational remarks, lithology observations, mud losses, or gas kicks",
            "aliases": ["operational remarks", "notes", "incidents", "lithology"]
        },
        "location": {
            "type": "string",
            "description": "Offshore block, basin, or field name (e.g. Krishna-Godavari Basin)",
            "aliases": ["basin", "field", "area", "rig location"]
        },
        "latitude": {
            "type": "string",
            "description": "Surface latitude coordinate in decimal degrees or DMS (e.g. 27.4728 N, 27°28'22.4\" N)",
            "aliases": ["lat", "surface latitude", "northing", "latitude coordinate", "lat deg"]
        },
        "longitude": {
            "type": "string",
            "description": "Surface longitude coordinate in decimal degrees or DMS (e.g. 94.9120 E, 94°54'43.2\" E)",
            "aliases": ["lon", "long", "surface longitude", "easting", "longitude coordinate", "long deg"]
        },
        "status": {
            "type": "string",
            "description": "Operational approval status (Approved, Under Review, Pending, Flagged)",
            "aliases": ["report status", "approval status"]
        },
        "solution": {
            "type": "string",
            "description": "Supervisor action or recommended directive",
            "aliases": ["supervisor action", "directive", "plan next 24 hours"]
        }
    }
}

class SchemaRegistry:
    """Registry of document extraction schemas."""
    _schemas: Dict[str, Dict[str, Any]] = {
        "ddr": DDR_SCHEMA
    }

    @classmethod
    def register_schema(cls, doc_type: str, schema: Dict[str, Any]):
        cls._schemas[doc_type.lower()] = schema

    @classmethod
    def get_schema(cls, doc_type: str = "ddr") -> Dict[str, Any]:
        return cls._schemas.get(doc_type.lower(), DDR_SCHEMA)

    @classmethod
    def build_extraction_prompt(cls, doc_type: str = "ddr") -> str:
        """
        Builds a high-precision prompt instructing the VLM to produce structured JSON
        matching the configured document schema.
        """
        schema = cls.get_schema(doc_type)
        fields = schema.get("fields", {})
        
        field_specs = []
        for key, val in fields.items():
            desc = val.get("description", "")
            ftype = val.get("type", "string")
            field_specs.append(f'  "{key}": "<{ftype}: {desc}>"')

        json_skeleton = "{\n" + ",\n".join(field_specs) + "\n}"

        return f"""You are an expert OCR and document analysis engine specializing in technical oil & gas well reports and Daily Drilling Reports (DDR).
Extract all visible text and structure from this document image.

Output your response strictly as valid JSON matching this exact schema:
```json
{json_skeleton}
```

Rules:
1. Preserve exact numbers, units (ppg, SG, m, ft, psi, hours), and well identifiers.
2. If a field is not present in the document, assign null or an empty string, do not guess.
3. For table sections and time logs, capture the tabular rows accurately.
4. Also include a top-level field `raw_markdown_text` capturing the full OCR content of the page in clean markdown format preserving table borders.
"""
