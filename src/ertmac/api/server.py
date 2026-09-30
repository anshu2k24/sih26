import os
import json
import asyncio
import logging
import uuid
import time
from pathlib import Path
from typing import Optional, Dict, Any, List

# Load .env file before any env reads
from dotenv import load_dotenv
load_dotenv()

import warnings
warnings.filterwarnings("ignore", message=r".*InconsistentVersionWarning.*")
try:
    import sklearn.exceptions
    _inconsistent_warning = getattr(sklearn.exceptions, "InconsistentVersionWarning", None)
    if _inconsistent_warning:
        warnings.filterwarnings("ignore", category=_inconsistent_warning)
except Exception:
    pass

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, Header, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent
import sys
if str(REPO_ROOT / "scripts") not in sys.path:
    sys.path.append(str(REPO_ROOT / "scripts"))

from nwis_api import NWISHistoricalAPI
from ertmac.api.state import get_app_state, ApplicationStateManager
from ertmac.api.schemas import (
    WellsResponse,
    WellStateResponse,
    HistoryResponse,
    EventsResponse,
    RiskResponse
)
from ertmac.streaming import SCIENTIFIC_LABEL

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger("ertmac.api")

app = FastAPI(
    title="eRTMAC-NWIS Application Backend",
    description=f"Orchestration Backend Layer for SIH 2026 PS121 — {SCIENTIFIC_LABEL}",
    version="2.0.0"
)

# Production Environment Security Validations
is_production = os.getenv("ENVIRONMENT", "").lower() == "production"
auth_required = os.getenv("AUTH_REQUIRED", "false").lower() == "true"

if is_production:
    if not auth_required:
        raise RuntimeError("FATAL CONFIGURATION ERROR: AUTH_REQUIRED must be set to 'true' in production.")
    cors_origins_env = os.getenv("CORS_ORIGINS", "")
    frontend_url = os.getenv("FRONTEND_URL", "").strip()
    combined_origins = []
    if cors_origins_env:
        combined_origins.extend([o.strip() for o in cors_origins_env.split(",") if o.strip()])
    if frontend_url and frontend_url not in combined_origins:
        combined_origins.append(frontend_url)
    
    # Filter out wildcards from literal origin list to comply with credentialed CORS
    allowed_origins = [o for o in combined_origins if "*" not in o]
    if not allowed_origins:
        allowed_origins = ["http://localhost:5173", "http://localhost:3000"]
else:
    cors_origins_env = os.getenv("CORS_ORIGINS", "")
    frontend_url = os.getenv("FRONTEND_URL", "").strip()
    dev_default_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]
    combined_origins = list(dev_default_origins)
    if cors_origins_env and cors_origins_env != "*":
        combined_origins.extend([o.strip() for o in cors_origins_env.split(",") if o.strip()])
    if frontend_url and frontend_url not in combined_origins:
        combined_origins.append(frontend_url)
    allowed_origins = list(dict.fromkeys([o for o in combined_origins if "*" not in o]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+)(:[0-9]+)?$|^https://([a-zA-Z0-9_\-]+\.)*vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
def root_probe():
    return {"status": "ok", "service": "ORIS eRTMAC-NWIS Production API", "version": "3.0.0"}

@app.api_route("/health", methods=["GET", "HEAD"], tags=["System Health"])
def health_probe():
    return {"status": "ok", "service": "ORIS eRTMAC-NWIS Production API", "version": "3.0.0"}

from ertmac.nwis.geospatial import GeospatialIntelligence
from ertmac.nwis.depth_correlation import DepthCorrelationEngine
from ertmac.auth.rbac import get_current_user, UserSession, Permission, require_permission
from ertmac.alerts.engine import global_alert_engine, AlertSeverity, AlertSource
from ertmac.audit.logger import global_audit_service
from ertmac.reports.generator import global_report_generator

# Register the auth router (Phase 1)
from ertmac.api.auth_router import router as auth_router
app.include_router(auth_router)

# Register notifications router (Phase 3)
from ertmac.api.notifications_router import router as notifications_router
app.include_router(notifications_router)

# Register modular OCR & RAG digital documentation router
try:
    from backend.main import router as ocr_digital_docs_router
    app.include_router(ocr_digital_docs_router)
except Exception as _ocr_err:
    logger.warning(f"Could not load modular OCR router: {_ocr_err}")

# Register documents router (Phase 4)
from ertmac.api.documents_router import router as documents_router
app.include_router(documents_router)

# Register timeline router (Phase 6)
from ertmac.api.timeline_router import router as timeline_router
app.include_router(timeline_router)

# Register reports router (Phase 7)
from ertmac.api.reports_router import router as reports_router
app.include_router(reports_router)

# Register health & provenance router (Phase 8)
from ertmac.api.health_router import router as health_router
app.include_router(health_router)

# Register analytics router (Phase 9 & 13)
from ertmac.api.analytics_router import router as analytics_router
app.include_router(analytics_router)

# Register PS121 Handwritten Notes OCR router
from ertmac.api.notes_router import router as notes_router
app.include_router(notes_router)

# Register PS121 RAG Intelligent Search router
from ertmac.rag.api.rag_router import router as rag_router
app.include_router(rag_router)

# Register ML Prediction router (Public Endpoints)
from ertmac.api.ml_predict_router import router as ml_predict_router
app.include_router(ml_predict_router)

VERIFIED_EVENTS_PATH = REPO_ROOT / "reports" / "tables" / "verified_event_episodes_v2.csv"
if not is_production and VERIFIED_EVENTS_PATH.exists():
    nwis_historical_api: NWISHistoricalAPI = NWISHistoricalAPI(str(VERIFIED_EVENTS_PATH))
else:
    nwis_historical_api: NWISHistoricalAPI = NWISHistoricalAPI()

geospatial_engine = GeospatialIntelligence()
depth_correlation_engine = DepthCorrelationEngine(
    geospatial_engine=geospatial_engine,
    nwis_historical_api=nwis_historical_api
)

from collections import defaultdict
from ertmac.alerts.hazard_classifier import evaluate_telemetry_hazards

class BroadcastManager:
    def __init__(self):
        self.queues: Dict[str, List[asyncio.Queue]] = defaultdict(list)
        self.running = False
        self._task = None

    def subscribe(self, well_id: str) -> asyncio.Queue:
        if not self.running or self._task is None or self._task.done():
            self.running = True
            self._task = asyncio.create_task(self._broadcast_loop())
        q = asyncio.Queue()
        self.queues[well_id].append(q)
        return q

    def unsubscribe(self, well_id: str, q: asyncio.Queue):
        if well_id in self.queues and q in self.queues[well_id]:
            self.queues[well_id].remove(q)

    def broadcast_event(self, well_id: str, msg: dict):
        queues = self.queues.get(well_id, [])
        for q in list(queues):
            try:
                q.put_nowait(msg)
            except Exception:
                pass

    def broadcast_all(self, msg: dict):
        """Broadcasts a typed message to all connected clients across all wells."""
        for queues in self.queues.values():
            for q in list(queues):
                try:
                    q.put_nowait(msg)
                except Exception:
                    pass

    async def start(self):
        if self.running and self._task and not self._task.done():
            return
        self.running = True
        self.triggered_hazards = set()
        self._task = asyncio.create_task(self._broadcast_loop())

    async def _broadcast_loop(self):
        state_mgr = get_app_state()
        last_keys = {}
        HISTORICAL_HAZARDS = [
            {"depth": 1420.0, "type": "STUCK_PIPE", "title": "⚠️ Stuck pipe risk (Hugin Fm)", "severity": AlertSeverity.HIGH, "message": "Historical stuck pipe incident at 1420m in offset well 15/9-F-12. Monitor torque and drag."},
            {"depth": 2180.0, "type": "LOSS", "title": "🚨 Severe mud loss (Skagerrak)", "severity": AlertSeverity.CRITICAL, "message": "Severe mud loss documented at 2180m in offset well 15/9-F-14. Check pit volume and mud weight."},
            {"depth": 2750.0, "type": "KICK", "title": "🚨 Gas influx / kick (Sleipner)", "severity": AlertSeverity.CRITICAL, "message": "Gas influx kick recorded at 2750m in offset well 15/9-F-4. Prepare shut-in procedures."},
            {"depth": 3120.0, "type": "PACKOFF", "title": "🚨 Shale pack-off (Smith Bank)", "severity": AlertSeverity.CRITICAL, "message": "Shale pack-off event logged at 3120m in offset well 15/9-F-1. Reciprocate string."},
        ]

        while self.running:
            try:
                await asyncio.sleep(0.03)
                for well_id, queues in list(self.queues.items()):
                    if not queues:
                        continue
                    st = state_mgr.get_well_state(well_id)
                    current_count = st.get("samples_received", 0)
                    current_md = st.get("current_md", 0.0)
                    state_well = st.get("well_id")
                    is_streaming = st.get("is_streaming", False)
                    speed = st.get("speed", 50.0)

                    if state_well != well_id:
                        continue

                    state_key = (current_count, current_md, is_streaming, speed)
                    if state_key != last_keys.get(well_id):
                        last_keys[well_id] = state_key

                        # If paused: broadcast PAUSED stream_status ONLY, do NOT advance or send sensor frames
                        if not is_streaming:
                            msg_status = {
                                "type": "stream_status",
                                "data": {
                                    "status": "PAUSED",
                                    "is_streaming": False,
                                    "well_id": well_id,
                                    "current_md": current_md,
                                    "samples_received": current_count,
                                    "speed": speed,
                                }
                            }
                            for q in list(queues):
                                try:
                                    q.put_nowait(msg_status)
                                except Exception:
                                    pass
                            continue

                        # When actively streaming:
                        if st.get("latest_sensor") is not None:
                            # 1. Proximity hazard alerts (synced across Web & Mobile)
                            for hz in HISTORICAL_HAZARDS:
                                hz_depth = float(hz["depth"])
                                hz_key = f"{well_id}-{hz_depth}"
                                if abs(current_md - hz_depth) <= 25.0 and hz_key not in self.triggered_hazards:
                                    self.triggered_hazards.add(hz_key)
                                    try:
                                        raw_sev = hz["severity"]
                                        sev_val = raw_sev if isinstance(raw_sev, AlertSeverity) else AlertSeverity(str(raw_sev))
                                        alert = global_alert_engine.create_alert(
                                            well_id=well_id,
                                            title=str(hz["title"]),
                                            description=str(hz["message"]),
                                            severity=sev_val,
                                            source=AlertSource.HISTORICAL_PROXIMITY,
                                            current_md=float(current_md),
                                            evidence=f"Historical offset well proximity match at {hz_depth}m",
                                            organization_id="00000000-0000-0000-0000-000000000001",
                                        )
                                        logger.info(f"Hazard proximity alert triggered: {hz['title']} at MD={current_md:.1f}m")
                                        if alert is not None:
                                            alert_msg = {"type": "alert_created", "data": alert.to_dict()}
                                            for q in list(queues):
                                                try:
                                                    q.put_nowait(alert_msg)
                                                except Exception:
                                                    pass
                                    except Exception as ex:
                                        logger.error(f"Error creating hazard proximity alert: {ex}")

                            # 2. ML anomaly evaluation
                            ml = st.get("ml", {})
                            if ml.get("status") == "SUCCESS" and (ml.get("risk_score") == 1.0 or (ml.get("risk_score") is not None and ml.get("risk_score") >= 0.5)):
                                try:
                                    meta = state_mgr.coords_metadata.get(well_id, {})
                                    org_id = meta.get("organization_id", "00000000-0000-0000-0000-000000000001")
                                    alert = evaluate_telemetry_hazards(
                                        sensor=st["latest_sensor"] or {},
                                        features=ml.get("features", {}),
                                        current_md=st["current_md"],
                                        well_id=well_id,
                                        organization_id=org_id
                                    )
                                    if alert:
                                        logger.info(f"ML Anomaly Alert created: {alert.alert_id} at MD={st['current_md']:.1f}m")
                                        for q in list(queues):
                                            try:
                                                q.put_nowait({"type": "alert_created", "data": alert.to_dict()})
                                            except Exception:
                                                pass
                                except Exception as alert_err:
                                    logger.error(f"Error evaluating hazards: {alert_err}")

                            msg_sensor = {"type": "sensor_update", "data": st["latest_sensor"]}
                            msg_ml = {"type": "ml_update", "data": ml}
                            msg_status = {
                                "type": "stream_status",
                                "data": {
                                    "status": "LIVE",
                                    "is_streaming": True,
                                    "well_id": well_id,
                                    "current_md": st["current_md"],
                                    "samples_received": current_count,
                                    "speed": speed,
                                }
                            }
                            
                            for q in list(queues):
                                try:
                                    q.put_nowait(msg_sensor)
                                    q.put_nowait(msg_ml)
                                    q.put_nowait(msg_status)
                                except Exception:
                                    pass
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in broadcast loop: {e}")
                await asyncio.sleep(1.0)

broadcaster = BroadcastManager()

from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    await broadcaster.start()
    yield
    broadcaster.running = False

app.router.lifespan_context = lifespan


def validate_well_id(well_id: str, state_mgr: ApplicationStateManager = Depends(get_app_state)):
    wells = [w["well_id"] for w in state_mgr.get_available_wells()]
    if well_id not in wells and not well_id.startswith("15/9"):
        raise HTTPException(status_code=404, detail=f"Well ID '{well_id}' not found. Available wells: {wells}")
    return well_id


# ============================================================
# SYSTEM ENDPOINTS
# ============================================================

@app.get("/health", tags=["System"])
@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "HEALTHY",
        "service": "eRTMAC-NWIS Orchestration Backend",
        "version": "2.0.0",
        "data_source": SCIENTIFIC_LABEL,
        "supabase_configured": bool(os.getenv("SUPABASE_URL")),
        "auth_required": os.getenv("AUTH_REQUIRED", "false").lower() == "true",
    }


# ============================================================
# WELL ENDPOINTS
# ============================================================

@app.get("/api/wells", response_model=WellsResponse, tags=["Wells"])
def list_wells(
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Returns list of available Volve wells."""
    return {"wells": state_mgr.get_available_wells()}


@app.get("/api/wells/{well_id:path}/state", response_model=WellStateResponse, tags=["Stream State"])
def get_well_state(
    well_id: str = Depends(validate_well_id),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
    user: UserSession = Depends(require_permission(Permission.VIEW_TELEMETRY)),
):
    """Returns current stream state, depth position, latest sensor, and ML gate status."""
    return state_mgr.get_well_state(well_id)


@app.get("/api/wells/{well_id:path}/sensors/latest", tags=["Sensors"])
def get_latest_sensor(
    well_id: str = Depends(validate_well_id),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
    user: UserSession = Depends(require_permission(Permission.VIEW_TELEMETRY)),
):
    """Returns the latest emitted sensor record."""
    latest = state_mgr.get_latest_sensor(well_id)
    if not latest:
        return {"status": "NO_TELEMETRY", "well_id": well_id, "latest_sensor": None}
    return {"status": "SUCCESS", "well_id": well_id, "latest_sensor": latest}


@app.get("/api/wells/{well_id:path}/sensors/history", response_model=HistoryResponse, tags=["Sensors"])
def get_sensor_history(
    well_id: str = Depends(validate_well_id),
    cutoff_md: Optional[float] = Query(None, description="Optional upper MD cutoff limit"),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
    user: UserSession = Depends(require_permission(Permission.VIEW_TELEMETRY)),
):
    """Returns strictly emitted causal sensor records <= cutoff_md. Never exposes future rows."""
    return state_mgr.get_sensor_history(well_id, cutoff_md=cutoff_md)


# ============================================================
# STREAM INTERACTIVE CONTROLS
# ============================================================

@app.post("/api/stream/start", tags=["Stream Control"])
def start_stream_endpoint(
    well_id: Optional[str] = Query(None, description="Well ID to start"),
    speed: Optional[float] = Query(None, description="Replay speed multiplier"),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Starts or unpauses real-time sensor stream simulation."""
    res = state_mgr.send_stream_command("start", well_id=well_id, speed=speed)
    target_well = well_id or state_mgr.stream_client.well_id or "15/9-F-15"
    st = state_mgr.get_well_state(target_well)
    broadcaster.broadcast_event(target_well, {
        "type": "stream_status",
        "data": {
            "status": "LIVE",
            "is_streaming": True,
            "speed": st.get("speed", 50.0),
            "well_id": target_well,
            "current_md": st["current_md"],
            "samples_received": st["samples_received"],
        }
    })
    return {"success": True, "message": "Stream started", **res}


@app.post("/api/stream/pause", tags=["Stream Control"])
def pause_stream_endpoint(
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Pauses real-time sensor stream simulation without resetting position."""
    res = state_mgr.send_stream_command("pause")
    target_well = state_mgr.stream_client.well_id or "15/9-F-15"
    st = state_mgr.get_well_state(target_well)
    broadcaster.broadcast_event(target_well, {
        "type": "stream_status",
        "data": {
            "status": "PAUSED",
            "is_streaming": False,
            "speed": st.get("speed", 50.0),
            "well_id": target_well,
            "current_md": st["current_md"],
            "samples_received": st["samples_received"],
        }
    })
    return {"success": True, "message": "Stream paused", **res}


@app.post("/api/stream/reset", tags=["Stream Control"])
def reset_stream_endpoint(
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Resets the active well's drilling session back to the surface (MD=0, speed=1x)."""
    target_well = state_mgr.stream_client.well_id or "15/9-F-15"
    res = state_mgr.send_stream_command("reset")
    broadcaster.broadcast_event(target_well, {
        "type": "stream_status",
        "data": {
            "status": "PAUSED",
            "is_streaming": False,
            "speed": 1.0,
            "well_id": target_well,
            "current_md": 0.0,
            "samples_received": 0,
        }
    })
    return {"success": True, "message": "Stream reset", **res}


@app.post("/api/stream/resume", tags=["Stream Control"])
def resume_stream_endpoint(
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Resumes real-time sensor stream simulation."""
    res = state_mgr.send_stream_command("resume")
    target_well = state_mgr.stream_client.well_id or "15/9-F-15"
    st = state_mgr.get_well_state(target_well)
    broadcaster.broadcast_event(target_well, {
        "type": "stream_status",
        "data": {
            "status": "LIVE",
            "is_streaming": True,
            "speed": st.get("speed", 50.0),
            "well_id": target_well,
            "current_md": st["current_md"],
            "samples_received": st["samples_received"],
        }
    })
    return {"success": True, "message": "Stream resumed", **res}


@app.post("/api/stream/reset", tags=["Stream Control"])
def reset_stream_endpoint(
    well_id: Optional[str] = Query(None, description="Well ID to reset"),
    speed: Optional[float] = Query(None, description="Replay speed multiplier"),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Resets real-time sensor stream simulation back to the surface/start."""
    target_well = well_id or state_mgr.stream_client.well_id or "15/9-F-15"
    res = state_mgr.send_stream_command("reset", well_id=target_well, speed=speed)
    st = state_mgr.get_well_state(target_well)
    broadcaster.broadcast_event(target_well, {
        "type": "stream_status",
        "data": {
            "status": "LIVE",
            "is_streaming": True,
            "speed": st.get("speed", 50.0),
            "well_id": target_well,
            "current_md": st["current_md"],
            "samples_received": st["samples_received"],
        }
    })
    return {"success": True, "message": "Stream reset to surface", **res}


@app.get("/api/stream/status", tags=["Stream Control"])
def get_stream_status_endpoint(
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Returns current stream simulation status."""
    return state_mgr.get_stream_status()


@app.get("/api/wells/{well_id:path}/events", response_model=EventsResponse, tags=["NWIS Intelligence"])
def get_offset_events(
    well_id: str = Depends(validate_well_id),
    current_md: float = Query(3000.0, description="Current depth position in meters"),
    radius: float = Query(100.0, description="Search radius in meters"),
    event_type: Optional[str] = Query(None, description="Optional event type filter"),
    user: UserSession = Depends(require_permission(Permission.VIEW_HISTORICAL_DATA)),
):
    """Retrieves offset DDR / NWIS event intelligence from Equinor Volve semantic dataset."""
    if not nwis_historical_api:
        raise HTTPException(status_code=503, detail="NWIS Historical API dataset unavailable.")
    res = nwis_historical_api.get_intelligence_by_depth(
        active_well_id=well_id,
        current_md=current_md,
        radius=radius,
        event_type=event_type,
        organization_id=user.organization_id
    )
    return res


@app.get("/api/wells/{well_id:path}/risk", response_model=RiskResponse, tags=["ML Risk"])
def get_risk_status(
    well_id: str = Depends(validate_well_id),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
    user: UserSession = Depends(require_permission(Permission.VIEW_PREDICTIONS)),
):
    """Consumes existing ML result. Returns ML_NOT_READY when readiness gate blocks inference."""
    return state_mgr.get_risk_status(well_id)


@app.get("/api/wells/{well_id:path}/nearby", tags=["Geospatial"])
def get_nearby_wells(
    well_id: str = Depends(validate_well_id),
    radius_km: float = Query(5.0, description="Search radius in kilometers"),
    user: UserSession = Depends(require_permission(Permission.VIEW_WELLS)),
):
    """Returns offset wells within radius_km of active well, sorted by Haversine distance."""
    nearby = geospatial_engine.find_nearby_wells(well_id, organization_id=user.organization_id, radius_km=radius_km)
    
    # The geospatial engine natively enforces tenant isolation against its source data

    active_meta = geospatial_engine.coords.get(well_id, {})
    return {
        "active_well": well_id,
        "active_well_metadata": active_meta,
        "radius_km": radius_km,
        "count": len(nearby),
        "nearby_wells": nearby
    }


@app.get("/api/wells/{well_id:path}/intelligence", tags=["NWIS Intelligence"])
def get_well_full_intelligence(
    well_id: str,
    active_well_id: Optional[str] = Query(None),
    user: UserSession = Depends(require_permission(Permission.VIEW_HISTORICAL_DATA)),
):
    """Returns complete historical DDR intelligence, well profile, and all verified events."""
    if not nwis_historical_api:
        raise HTTPException(status_code=503, detail="NWIS Historical API dataset unavailable.")

    res = nwis_historical_api.get_well_full_intelligence(well_id, organization_id=user.organization_id)

    distance_km = None
    distance_m = None

    if geospatial_engine.coordinates_available:
        well_meta = geospatial_engine.coords.get(well_id, {})
        res["well_metadata"] = well_meta

        if active_well_id and active_well_id in geospatial_engine.coords and well_id in geospatial_engine.coords:
            from ertmac.nwis.geospatial import haversine_distance_km
            a_meta = geospatial_engine.coords[active_well_id]
            w_meta = geospatial_engine.coords[well_id]
            if a_meta.get("latitude") and w_meta.get("latitude"):
                dist_km = haversine_distance_km(
                    a_meta["latitude"], a_meta["longitude"],
                    w_meta["latitude"], w_meta["longitude"]
                )
                distance_km = round(dist_km, 3)
                distance_m = round(dist_km * 1000.0, 1)
    else:
        res["well_metadata"] = {"well_id": well_id, "status": "Historical"}

    res["active_well_id"] = active_well_id
    res["distance_km"] = distance_km
    res["distance_m"] = distance_m
    return res


# ============================================================
# KNOWLEDGE REPOSITORY
# ============================================================

@app.get("/api/knowledge/search", tags=["Knowledge Repository"])
def search_knowledge(
    q: Optional[str] = Query(None),
    well_id: Optional[str] = Query(None),
    event_type: Optional[str] = Query(None),
    domain: Optional[str] = Query(None),
    document_source: Optional[str] = Query(None),
    min_md: Optional[float] = Query(None),
    max_md: Optional[float] = Query(None),
    sort_by: str = Query("depth_asc"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: UserSession = Depends(require_permission(Permission.VIEW_HISTORICAL_DATA)),
):
    """Searches verified historical drilling knowledge records deterministically."""
    if not nwis_historical_api:
        raise HTTPException(status_code=503, detail="NWIS Historical API dataset unavailable.")

    return nwis_historical_api.search_knowledge(
        q=q,
        well_id=well_id,
        event_type=event_type,
        domain=domain,
        document_source=document_source,
        min_md=min_md,
        max_md=max_md,
        sort_by=sort_by,
        limit=limit,
        offset=offset,
        organization_id=user.organization_id
    )


# ============================================================
# HISTORICAL DEPTH CORRELATION
# ============================================================

@app.get("/api/wells/{active_well_id:path}/historical-proximity", tags=["NWIS Depth Correlation"])
def get_historical_depth_proximity(
    active_well_id: str,
    current_md: float = Query(3000.0),
    radius_km: float = Query(5.0),
    depth_window_m: float = Query(50.0),
    user: UserSession = Depends(require_permission(Permission.VIEW_HISTORICAL_DATA)),
):
    """
    Deterministically correlates active well current_md position against historical events
    in nearby offset wells. SURFACES PROXIMITY ALERTS WITH EXPLICIT NOT-A-PREDICTION DISCLAIMERS.
    """
    return depth_correlation_engine.evaluate_historical_proximity(
        active_well_id=active_well_id,
        current_md=current_md,
        radius_km=radius_km,
        depth_window_m=depth_window_m,
        organization_id=user.organization_id,
    )


# ============================================================
# ALERT ENGINE
# ============================================================

@app.get("/api/alerts", tags=["Alert Engine"])
def get_alerts(
    well_id: Optional[str] = Query(None),
    user: UserSession = Depends(require_permission(Permission.VIEW_ALERTS)),
):
    """Returns active and historical operational drilling alerts."""
    alerts = global_alert_engine.get_active_alerts(organization_id=user.organization_id, well_id=well_id)
    return {"count": len(alerts), "alerts": alerts}


@app.get("/api/alerts/{alert_id}", tags=["Alert Engine"])
def get_alert_detail(
    alert_id: str,
    user: UserSession = Depends(require_permission(Permission.VIEW_ALERTS)),
):
    """Returns a single alert by ID."""
    alert = global_alert_engine._get_alert_item(alert_id, organization_id=user.organization_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    return alert.to_dict()


@app.post("/api/alerts/{alert_id}/acknowledge", tags=["Alert Engine"])
def acknowledge_alert(
    alert_id: str,
    user: UserSession = Depends(require_permission(Permission.ACKNOWLEDGE_ALERT)),
):
    """Acknowledges an active operational alert. Requires ACKNOWLEDGE_ALERT permission."""
    alt = global_alert_engine.acknowledge_alert(alert_id, user.user_id, organization_id=user.organization_id)
    if not alt:
        raise HTTPException(status_code=404, detail="Alert not found.")
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="ALERT_ACKNOWLEDGED",
        resource_type="ALERT",
        resource_id=alert_id,
        well_id=alt.well_id,
        organization_id=user.organization_id,
    )
    broadcaster.broadcast_event(alt.well_id, {
        "type": "alert_acknowledged",
        "data": {
            "alert_id": alert_id,
            "worker_id": user.user_id,
            "well_id": alt.well_id,
        }
    })
    return alt.to_dict()


class SafetyAlertAckRequest(BaseModel):
    workerId: Optional[str] = "MobileWorker"
    alertId: Optional[str] = None
    severity: Optional[str] = None
    message: Optional[str] = None
    timestamp: Optional[str] = None
    acknowledged: Optional[bool] = True


@app.post("/api/safety/alerts/ack", tags=["Alert Engine"])
def log_safety_alert_ack(payload: SafetyAlertAckRequest):
    """Logs mobile worker alert acknowledgement, records audit log, and broadcasts over WebSocket."""
    alert_id = payload.alertId or "unknown"
    worker_id = payload.workerId or "MobileWorker"

    alt = global_alert_engine.acknowledge_alert(alert_id, worker_id, organization_id="00000000-0000-0000-0000-000000000001")
    well_id = alt.well_id if alt else "15/9-F-15"

    global_audit_service.log_event(
        actor_id=worker_id,
        actor_role="WORKER",
        action="MOBILE_ALERT_ACKNOWLEDGED",
        resource_type="ALERT",
        resource_id=alert_id,
        well_id=well_id,
        organization_id="00000000-0000-0000-0000-000000000001",
        payload={"worker_id": worker_id, "alert_id": alert_id}
    )

    queues = broadcaster.queues.get(well_id, [])
    ack_msg = {
        "type": "alert_acknowledged",
        "data": {
            "alert_id": alert_id,
            "worker_id": worker_id,
            "well_id": well_id,
            "timestamp": payload.timestamp
        }
    }
    for q in list(queues):
        try:
            q.put_nowait(ack_msg)
        except Exception:
            pass

    return {"success": True, "alert_id": alert_id, "acknowledged_by": worker_id}


@app.post("/api/safety/workers", tags=["Alert Engine"])
def register_safety_worker(payload: Dict[str, Any]):
    """Registers a mobile safety worker device session."""
    worker_id = payload.get("workerId") or payload.get("name") or "MobileWorker"
    global_audit_service.log_event(
        actor_id=worker_id,
        actor_role="WORKER",
        action="WORKER_REGISTERED",
        resource_type="WORKER_DEVICE",
        resource_id=worker_id,
        organization_id="00000000-0000-0000-0000-000000000001",
        payload=payload
    )
    return {"status": "SUCCESS", "workerId": worker_id}


# ============================================================
# PHYSICAL BLE GATEWAY ENDPOINTS
# ============================================================

gateway_alerts_queue: List[Dict[str, Any]] = []

class GatewayAlertPayload(BaseModel):
    alert_id: str
    type: str
    severity: str
    zone: str
    message: str
    timestamp: Optional[Any] = None
    sequence: Optional[int] = None


@app.post("/api/safety/gateway/alerts", tags=["BLE Gateway"])
def enqueue_gateway_alert(payload: GatewayAlertPayload):
    """Enqueues an authoritative alert for physical BLE gateway broadcast."""
    alert_dict = payload.model_dump()
    if not alert_dict.get("sequence"):
        alert_dict["sequence"] = len(gateway_alerts_queue) + 1
    gateway_alerts_queue.append(alert_dict)
    if len(gateway_alerts_queue) > 100:
        gateway_alerts_queue.pop(0)
    return {"status": "enqueued", "alert": alert_dict}


@app.get("/api/safety/gateway/pending", tags=["BLE Gateway"])
def get_pending_gateway_alerts(limit: int = Query(10, ge=1, le=50)):
    """Returns unbroadcast alerts for ESP32 / BLE gateways connected via Wi-Fi/LAN."""
    return {"pending_count": len(gateway_alerts_queue), "alerts": gateway_alerts_queue[:limit]}


@app.post("/api/safety/gateway/test-alert", tags=["BLE Gateway"])
def create_hardware_test_alert(mode: str = Query("HARDWARE_TEST_NOT_PRODUCTION")):
    """
    Dedicated bench-test endpoint for physically validating the ESP32 -> Phone BLE alert channel.
    Explicitly tagged 'HARDWARE TEST — NOT PRODUCTION'.
    """
    if mode != "HARDWARE_TEST_NOT_PRODUCTION":
        raise HTTPException(status_code=400, detail="Must specify mode=HARDWARE_TEST_NOT_PRODUCTION")
    test_id = f"ALT-TEST-{uuid.uuid4().hex[:6].upper()}"
    test_alert = {
        "alert_id": test_id,
        "type": "GAS_LEAK",
        "severity": "CRITICAL",
        "zone": "RIG_FLOOR",
        "message": "HARDWARE TEST — NOT PRODUCTION: Verifying ESP32 physical BLE transmission to worker handset.",
        "timestamp": int(time.time()),
        "sequence": len(gateway_alerts_queue) + 1,
    }
    gateway_alerts_queue.append(test_alert)
    return {"status": "test_alert_created", "alert": test_alert}



@app.post("/api/alerts/{alert_id}/investigate", tags=["Alert Engine"])
def start_investigation(
    alert_id: str,
    user: UserSession = Depends(require_permission(Permission.INVESTIGATE_ALERT)),
):
    """Moves alert to INVESTIGATING status."""
    alt = global_alert_engine.start_investigation(alert_id, user.user_id, organization_id=user.organization_id)
    if not alt:
        raise HTTPException(status_code=404, detail="Alert not found.")
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="ALERT_INVESTIGATION_STARTED",
        resource_type="ALERT",
        resource_id=alert_id,
        well_id=alt.well_id,
        organization_id=user.organization_id,
    )
    return alt.to_dict()


@app.post("/api/alerts/{alert_id}/assign", tags=["Alert Engine"])
def assign_alert(
    alert_id: str,
    assignee_id: str = Query(..., description="UUID or identifier of user to assign alert to"),
    user: UserSession = Depends(require_permission(Permission.INVESTIGATE_ALERT)),
):
    """Assigns an alert to a team member."""
    alt = global_alert_engine.assign_alert(alert_id, assignee_id, organization_id=user.organization_id)
    if not alt:
        raise HTTPException(status_code=404, detail="Alert not found.")
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="ALERT_ASSIGNED",
        resource_type="ALERT",
        resource_id=alert_id,
        well_id=alt.well_id,
        organization_id=user.organization_id,
        payload={"assigned_to": assignee_id},
    )
    return alt.to_dict()


@app.get("/api/alerts/{alert_id}/notes", tags=["Alert Engine"])
def get_alert_notes(
    alert_id: str,
    user: UserSession = Depends(require_permission(Permission.VIEW_ALERTS)),
):
    """Returns notes added to an alert."""
    return {"alert_id": alert_id, "notes": global_alert_engine.get_notes(alert_id, organization_id=user.organization_id)}


@app.post("/api/alerts/{alert_id}/notes", tags=["Alert Engine"])
def add_alert_note(
    alert_id: str,
    note_text: str = Query(..., description="Note content"),
    user: UserSession = Depends(require_permission(Permission.INVESTIGATE_ALERT)),
):
    """Adds an operational note to an alert."""
    if not note_text or not note_text.strip():
        raise HTTPException(status_code=400, detail="Note text cannot be empty.")

    note = global_alert_engine.add_note(alert_id, user.user_id, note_text)
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="ALERT_NOTE_ADDED",
        resource_type="ALERT",
        resource_id=alert_id,
        organization_id=user.organization_id,
        payload={"note_text": note_text},
    )
    return {"status": "success", "note": note}


@app.post("/api/alerts/{alert_id}/resolve", tags=["Alert Engine"])
def resolve_alert(
    alert_id: str,
    notes: str = Query(..., description="Resolution summary is required"),
    user: UserSession = Depends(require_permission(Permission.RESOLVE_ALERT)),
):
    """Resolves an operational alert with mandatory investigation notes."""
    if not notes or not notes.strip():
        raise HTTPException(
            status_code=400,
            detail="Resolution summary is required. Provide notes query parameter."
        )
    alt = global_alert_engine.resolve_alert(alert_id, user.user_id, notes, organization_id=user.organization_id)
    if not alt:
        raise HTTPException(status_code=404, detail="Alert not found.")
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="ALERT_RESOLVED",
        resource_type="ALERT",
        resource_id=alert_id,
        well_id=alt.well_id,
        organization_id=user.organization_id,
    )
    return alt.to_dict()


@app.post("/api/alerts/test", tags=["Alert Engine"])
async def trigger_test_alert_endpoint(
    well_id: str = Query("15/9-F-15", description="Target well ID"),
    severity: str = Query("CRITICAL", description="CRITICAL, HIGH, MEDIUM, LOW"),
    title: str = Query("⚠ DRILLING SAFETY ALERT", description="Alert headline"),
    message: str = Query("Abnormal influx detected near bit position. Verify well integrity and prepare muster.", description="Alert description"),
    state_mgr: ApplicationStateManager = Depends(get_app_state),
):
    """Triggers an instantaneous test alert broadcast over WebSocket to mobile & web consoles."""
    st = state_mgr.get_well_state(well_id)
    current_md = st.get("current_md", 3240.0) or 3240.0
    sev_enum = getattr(AlertSeverity, severity.upper(), AlertSeverity.CRITICAL)
    alert = global_alert_engine.create_alert(
        well_id=well_id,
        title=title,
        description=message,
        severity=sev_enum,
        source=AlertSource.ML_PREDICTION,
        current_md=current_md,
        evidence="Manual test trigger via API",
        organization_id="00000000-0000-0000-0000-000000000001",
    )
    alert_dict = alert.to_dict() if alert is not None else {
        "well_id": well_id,
        "title": title,
        "description": message,
        "severity": sev_enum.value,
        "current_md": current_md
    }
    # Broadcast to all connected WebSocket clients on this well
    queues = broadcaster.queues.get(well_id, [])
    for q in list(queues):
        try:
            q.put_nowait({"type": "alert_created", "data": alert_dict})
        except Exception:
            pass
    return {"success": True, "alert": alert_dict, "broadcast_clients": len(queues)}


# ============================================================
# AUDIT TRAIL
# ============================================================

@app.get("/api/audit", tags=["Audit Trail"])
def get_audit_logs(
    well_id: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    actor_id: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: UserSession = Depends(require_permission(Permission.VIEW_AUDIT)),
):
    """Returns immutable operational audit log events. Supabase-backed when configured."""
    events = global_audit_service.get_events(
        well_id=well_id,
        action=action,
        actor_id=actor_id,
        organization_id=user.organization_id,
        limit=limit,
        offset=offset,
    )
    return {"count": len(events), "events": events}


# ============================================================
# REPORTS
# ============================================================

@app.get("/api/reports/ddr", tags=["Reports"])
def generate_ddr_report(
    well_id: str = Query("15/9-F-14"),
    user: UserSession = Depends(require_permission(Permission.GENERATE_REPORTS)),
):
    """Generates Daily Drilling Report (DDR) summary from live telemetry and Volve DDR data."""
    st = get_app_state().get_well_state(well_id)
    rpt = global_report_generator.generate_daily_drilling_report(
        well_id=well_id,
        current_md=st["current_md"],
        tvd=st.get("tvd"),
        sensor_summary=st["latest_sensor"] or {}
    )
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="REPORT_GENERATED",
        resource_type="REPORT",
        resource_id=rpt["report_id"],
        well_id=well_id,
        organization_id=user.organization_id,
    )
    return rpt


# ============================================================
# SETTINGS
# ============================================================

from pydantic import BaseModel
from ertmac.config.settings import get_system_settings as fetch_sys_settings
from ertmac.notifications.preferences import (
    get_user_preferences,
    update_user_preferences,
    delete_user_preferences,
)

class SystemSettingsUpdateRequest(BaseModel):
    search_radius_km_default: Optional[float] = None
    depth_window_m_default: Optional[float] = None
    notification_recipient_email: Optional[str] = None
    email_rate_limit_per_sec: Optional[int] = 4
    send_to_login_account: Optional[bool] = None
    email_enabled: Optional[bool] = None
    critical_alerts: Optional[bool] = None
    high_alerts: Optional[bool] = None
    medium_alerts: Optional[bool] = None
    historical_alerts: Optional[bool] = None
    system_notifications: Optional[bool] = None
    report_notifications: Optional[bool] = None

@app.get("/api/settings", tags=["Configuration"])
def get_system_settings(user: UserSession = Depends(get_current_user)):
    """Returns custom Supabase settings for the individual authenticated user."""
    user_prefs = get_user_preferences(user.user_id, default_email=user.email)
    sys_env = fetch_sys_settings()
    if not user_prefs.get("notification_recipient_email") and user.email:
        user_prefs["notification_recipient_email"] = user.email
    return {
        **sys_env,
        **user_prefs,
        "user_id": user.user_id,
        "user_email": user.email,
        "user_role": user.role.value,
    }

from ertmac.config.settings import get_system_settings as fetch_sys_settings, update_system_settings as save_sys_settings

@app.put("/api/settings", tags=["Configuration"])
def update_system_settings_endpoint(
    request: SystemSettingsUpdateRequest,
    user: UserSession = Depends(get_current_user),
):
    """Creates or updates individual user configuration in Supabase and syncs runtime settings."""
    updates = {k: v for k, v in request.model_dump(exclude_unset=True).items() if v is not None}
    if updates.get("send_to_login_account") is True and user.email and "notification_recipient_email" not in updates:
        updates["notification_recipient_email"] = user.email
    updated = update_user_preferences(user.user_id, updates, default_email=user.email)
    sys_env = save_sys_settings(updates)
    
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="USER_SETTINGS_UPDATED",
        resource_type="SETTINGS",
        resource_id=f"USER_SETTINGS_{user.user_id}",
        organization_id=user.organization_id,
        payload=updates,
    )
    return {
        **sys_env,
        **updated,
        "user_id": user.user_id,
        "user_email": user.email,
        "user_role": user.role.value,
    }

@app.delete("/api/settings", tags=["Configuration"])
def delete_system_settings_endpoint(
    user: UserSession = Depends(get_current_user),
):
    """Deletes individual user custom settings from Supabase and resets to default configuration."""
    reset_prefs = delete_user_preferences(user.user_id, default_email=user.email)
    global_audit_service.log_event(
        actor_id=user.user_id,
        actor_role=user.role.value,
        action="USER_SETTINGS_RESET",
        resource_type="SETTINGS",
        resource_id=f"USER_SETTINGS_{user.user_id}",
        organization_id=user.organization_id,
        payload={"reset": True},
    )
    sys_env = fetch_sys_settings()
    return {
        **sys_env,
        **reset_prefs,
        "user_id": user.user_id,
        "user_email": user.email,
        "user_role": user.role.value,
    }




# ============================================================
# WEBSOCKET GATEWAY (preserved from Phase 1)
# ============================================================

from ertmac.auth.rbac import authenticate_websocket_session

@app.websocket("/api/ws/wells/{well_id:path}")
async def websocket_gateway(websocket: WebSocket, well_id: str):
    """
    Application WebSocket Gateway.
    Transmits typed messages to authenticated frontend clients:
    - sensor_update
    - ml_update
    - stream_status
    """
    session = authenticate_websocket_session(websocket, well_id=well_id)
    if not session:
        await websocket.close(code=1008, reason="Authentication failed or token invalid")
        return

    await websocket.accept()
    logger.info(f"WebSocket client connected for well '{well_id}' (User: {session.email}, Org: {session.organization_id})")
    state_mgr = get_app_state()

    # Auto-start stream if not already running when a client connects
    if not state_mgr.stream_client.is_streaming:
        state_mgr.send_stream_command("start", well_id=well_id)

    q = None
    try:
        st = state_mgr.get_well_state(well_id)
        await websocket.send_json({
            "type": "stream_status",
            "data": {
                "well_id": well_id,
                "status": st["stream_status"],
                "is_streaming": st.get("is_streaming", False),
                "speed": st.get("speed", 50.0),
                "current_md": st["current_md"],
                "samples_received": st["samples_received"],
                "data_source": SCIENTIFIC_LABEL
            }
        })

        if st["latest_sensor"]:
            await websocket.send_json({
                "type": "sensor_update",
                "data": st["latest_sensor"]
            })
            await websocket.send_json({
                "type": "ml_update",
                "data": st["ml"]
            })

        await broadcaster.start()
        q = broadcaster.subscribe(well_id)
        while True:
            msg = await q.get()
            await websocket.send_json(msg)

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for well '{well_id}'")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
    finally:
        if q is not None:
            broadcaster.unsubscribe(well_id, q)

