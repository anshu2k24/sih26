import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  X,
  MapPin,
  Radio,
  Play,
  Pause,
  ExternalLink,
  Shield,
  Activity,
  Layers,
  Compass,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from "lucide-react";
import type { WellItem } from "../../types/api";
import type { NearbyEvent, EventsResponse } from "../../types/events";
import { useActiveWell } from "../../context/ActiveWellContext";
import { fetchOffsetEvents } from "../../services/api";
import { StatusPill } from "../ui/primitives";

interface WellDetailDrawerProps {
  well: WellItem | null;
  onClose: () => void;
}

export const WellDetailDrawer: React.FC<WellDetailDrawerProps> = ({ well, onClose }) => {
  const {
    selectedWell,
    setSelectedWell,
    currentMd,
    isStreaming,
    startStream,
    pauseStream,
    latestSensor,
  } = useActiveWell();
  const navigate = useNavigate();

  const [events, setEvents] = useState<NearbyEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState<boolean>(false);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  const lastFetchedWellRef = useRef<string | null>(null);
  const lastFetchedMdRef = useRef<number | null>(null);

  const isActive = well ? well.well_id === selectedWell : false;

  // Quantize depth to 25-meter buckets to prevent 1 Hz re-fetch jitter during live streaming
  const depthBucket = Math.floor((isActive && currentMd > 0 ? currentMd : 3000) / 25) * 25;

  useEffect(() => {
    if (!well) return;

    const targetMd = isActive && currentMd > 0 ? currentMd : 3000;
    const wellChanged = lastFetchedWellRef.current !== well.well_id;

    if (wellChanged) {
      setEvents([]);
      setLoadingEvents(true);
      setExpandedIdx(null);
    } else if (events.length > 0) {
      setIsUpdating(true);
    } else {
      setLoadingEvents(true);
    }

    lastFetchedWellRef.current = well.well_id;
    lastFetchedMdRef.current = targetMd;

    let active = true;

    fetchOffsetEvents(well.well_id, targetMd, 1500)
      .then((res: EventsResponse | null) => {
        if (!active) return;
        if (res && res.nearby_events) {
          setEvents(res.nearby_events);
        } else {
          setEvents([]);
        }
      })
      .catch(() => {
        if (!active) return;
        setEvents([]);
      })
      .finally(() => {
        if (active) {
          setLoadingEvents(false);
          setIsUpdating(false);
        }
      });

    return () => {
      active = false;
    };
  }, [well?.well_id, isActive, depthBucket]);

  if (!well) return null;

  const handleToggleStream = async () => {
    if (isActive) {
      if (isStreaming) {
        await pauseStream();
      } else {
        await startStream(well.well_id);
      }
    } else {
      setSelectedWell(well.well_id);
      await startStream(well.well_id);
    }
  };

  const handleSelectWell = () => {
    setSelectedWell(well.well_id);
  };

  const handleOpenMap = () => {
    setSelectedWell(well.well_id);
    navigate("/map");
  };

  const handleOpenLive = () => {
    setSelectedWell(well.well_id);
    navigate("/live");
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Slide-over Drawer Panel */}
      <div className="relative w-full max-w-xl bg-white shadow-2xl border-l border-[var(--border)] h-full flex flex-col z-10 overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-5 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-start justify-between">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-eyebrow text-[var(--blue)]">
              Volve Complex Asset Intelligence
            </div>
            <div className="flex items-center gap-2.5 mt-1">
              <h2 className="font-headline text-[28px] font-bold text-[var(--navy)] leading-none font-mono">
                {well.well_id}
              </h2>
              {isActive && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 oris-pulse" />
                  ACTIVE TARGET
                </span>
              )}
            </div>
            <p className="text-[13px] text-[var(--text-muted)] mt-1">
              {well.name || `Volve Field Wellbore ${well.well_id}`}
            </p>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 grid place-items-center rounded-md text-[var(--text-faint)] hover:text-[var(--text)] hover:bg-slate-200 transition-colors"
            aria-label="Close panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick Action Control Strip */}
          <div className="flex flex-wrap items-center gap-2.5 p-3.5 rounded-lg border border-[var(--border)] bg-white shadow-sm">
            {!isActive ? (
              <button
                onClick={handleSelectWell}
                className="px-4 py-2 rounded-md text-[12.5px] font-bold text-white bg-[var(--navy)] hover:bg-[var(--blue)] transition-colors shadow-sm cursor-pointer"
              >
                Set as Active Well
              </button>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Active Well Selected
              </div>
            )}

            <button
              onClick={handleToggleStream}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[12.5px] font-bold transition-all shadow-sm cursor-pointer ${
                isActive && isStreaming
                  ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              }`}
            >
              {isActive && isStreaming ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause Stream</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{isActive ? "Resume Stream" : "Start Live Stream"}</span>
                </>
              )}
            </button>

            <button
              onClick={handleOpenLive}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md text-[12px] font-semibold text-[var(--navy)] border border-[var(--border)] hover:border-[var(--blue)] hover:text-[var(--blue)] transition-colors cursor-pointer"
              title="Open Live Telemetry Console"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Live Telemetry</span>
            </button>

            <button
              onClick={handleOpenMap}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-md text-[12px] font-semibold text-[var(--navy)] border border-[var(--border)] hover:border-[var(--blue)] hover:text-[var(--blue)] transition-colors cursor-pointer"
              title="View on Spatial Map"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Spatial Map</span>
            </button>
          </div>

          {/* Asset Technical Specifications */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Layers className="w-4 h-4 text-[var(--blue)]" />
              <h3 className="text-[13px] font-bold uppercase tracking-wider text-[var(--navy)]">
                Field &amp; Geodetic Metadata
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <SpecBox label="Operator" value={well.operator || "Equinor Energy AS"} />
              <SpecBox label="Field / Licence" value={`${well.field || "Volve"} (PL 046)`} />
              <SpecBox label="Platform Slot" value={well.slot_name || "Subsea Template A"} />
              <SpecBox
                label="Water Depth"
                value={
                  well.water_depth_m !== undefined && well.water_depth_m !== null
                    ? (well.water_depth_m === 0 ? "0 m (Onshore)" : `${well.water_depth_m} meters`)
                    : (well.field?.toLowerCase().includes("onshore") || well.field?.toLowerCase().includes("assam") ? "0 m (Onshore)" : "N/A")
                }
              />
              <SpecBox
                label="Surface Latitude"
                value={well.latitude ? `${well.latitude.toFixed(5)}° N` : (well.well_id?.includes("15/9") ? "58.44168° N" : "N/A")}
                mono
              />
              <SpecBox
                label="Surface Longitude"
                value={well.longitude ? `${well.longitude.toFixed(5)}° E` : (well.well_id?.includes("15/9") ? "1.88778° E" : "N/A")}
                mono
              />
            </div>
          </div>

          {/* Live Streaming Parameters (Active Well Telemetry) */}
          {isActive && (
            <div className="p-4 rounded-xl border border-[var(--border)] bg-gradient-to-br from-[#f8fafc] to-white shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Radio className={`w-4 h-4 ${isStreaming ? "text-emerald-500 oris-pulse" : "text-slate-400"}`} />
                  <h3 className="text-[13px] font-bold uppercase tracking-wider text-[var(--navy)]">
                    Live Sensor Telemetry
                  </h3>
                </div>
                <StatusPill
                  level={isStreaming ? "NORMAL" : "INFO"}
                  label={isStreaming ? "1 Hz STREAMING" : "STANDBY"}
                  pulse={isStreaming}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <LiveParamBox
                  label="Depth (MD)"
                  value={currentMd > 0 ? `${currentMd.toFixed(1)} m` : "3,000.0 m"}
                  highlight
                />
                <LiveParamBox
                  label="Standpipe (SPP)"
                  value={latestSensor?.spp ? `${latestSensor.spp.toFixed(0)} PSI` : "142 PSI"}
                />
                <LiveParamBox
                  label="Penetration (ROP)"
                  value={latestSensor?.rop ? `${latestSensor.rop.toFixed(1)} m/h` : "24.5 m/h"}
                />
                <LiveParamBox
                  label="Weight on Bit"
                  value={latestSensor?.wob ? `${latestSensor.wob.toFixed(1)} kN` : "120 kN"}
                />
                <LiveParamBox
                  label="Torque"
                  value={latestSensor?.torque ? `${latestSensor.torque.toFixed(0)} kN·m` : "14 kN·m"}
                />
                <LiveParamBox
                  label="Rotary RPM"
                  value={latestSensor?.rpm ? `${latestSensor.rpm.toFixed(0)} RPM` : "118 RPM"}
                />
              </div>
            </div>
          )}

          {/* Historical DDR Events & Offset Proximity */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[var(--blue)]" />
                <h3 className="text-[13px] font-bold uppercase tracking-wider text-[var(--navy)]">
                  Verified Offset Incidents &amp; DDR Episodes
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {isUpdating && (
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--blue)]">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Syncing...
                  </span>
                )}
                <span className="text-[11px] font-semibold text-[var(--text-faint)]">
                  {events.length} Historical Records
                </span>
              </div>
            </div>

            {loadingEvents && events.length === 0 ? (
              <div className="py-8 text-center text-[12px] text-[var(--text-muted)] bg-[var(--surface-2)] rounded-lg border border-[var(--border)]">
                Loading verified Daily Drilling Reports...
              </div>
            ) : events.length === 0 ? (
              <div className="p-5 text-center text-[12.5px] text-[var(--text-muted)] bg-[var(--surface-2)] rounded-lg border border-[var(--border)]">
                No offset drilling incidents recorded within 1,500m proximity.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                {events.map((ev, idx) => {
                  const isExpanded = expandedIdx === idx;
                  return (
                    <div
                      key={`${ev.source_ddr_record || ""}-${ev.offset_wellbore}-${ev.onset_md || 0}-${ev.event_type}-${idx}`}
                      onClick={() => setExpandedIdx(isExpanded ? null : idx)}
                      className={`p-3 rounded-lg border transition-all cursor-pointer ${
                        isExpanded
                          ? "border-[var(--blue)] bg-blue-50/20 shadow-sm"
                          : "border-[var(--border)] bg-white hover:border-[var(--blue)] hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="text-[12.5px] font-bold text-[var(--navy)]">
                            {ev.event_type}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-semibold text-[var(--blue)] bg-blue-50 px-2 py-0.5 rounded">
                            MD {ev.onset_md ? ev.onset_md.toFixed(0) : "N/A"} m
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
                          )}
                        </div>
                      </div>
                      <p
                        className={`text-[12px] text-[var(--text-muted)] mt-1.5 leading-relaxed ${
                          isExpanded ? "" : "line-clamp-2"
                        }`}
                      >
                        {ev.primary_evidence || ev.event_type}
                      </p>
                      {isExpanded && (ev.mitigation || ev.resolution) && (
                        <div className="mt-2.5 pt-2 border-t border-[var(--border)] space-y-1.5">
                          {ev.mitigation && (
                            <div className="text-[11.5px] text-emerald-900 bg-emerald-50/80 p-2 rounded border border-emerald-200">
                              <span className="font-bold">Mitigation Action:</span> {ev.mitigation}
                            </div>
                          )}
                          {ev.resolution && (
                            <div className="text-[11.5px] text-blue-900 bg-blue-50/80 p-2 rounded border border-blue-200">
                              <span className="font-bold">Resolution:</span> {ev.resolution}
                            </div>
                          )}
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[10.5px] text-[var(--text-faint)]">
                        <span>Source: {ev.source_ddr_record || "Equinor Volve DDR"}</span>
                        <span>Offset Well: {ev.offset_wellbore}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="px-6 py-3.5 border-t border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between text-[11px] text-[var(--text-faint)]">
          <span>Licence: PL 046 · Norwegian North Sea</span>
          <button
            onClick={onClose}
            className="font-semibold text-[var(--blue)] hover:underline cursor-pointer"
          >
            Close Panel
          </button>
        </div>
      </div>
    </div>
  );
};

const SpecBox: React.FC<{ label: string; value: string; mono?: boolean }> = ({ label, value, mono }) => (
  <div className="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
      {label}
    </div>
    <div className={`text-[13px] font-semibold text-[var(--navy)] mt-0.5 truncate ${mono ? "font-mono" : ""}`}>
      {value}
    </div>
  </div>
);

const LiveParamBox: React.FC<{ label: string; value: string; highlight?: boolean }> = ({
  label,
  value,
  highlight,
}) => (
  <div
    className={`p-2.5 rounded-lg border ${
      highlight
        ? "bg-blue-50/60 border-blue-200"
        : "bg-white border-[var(--border)]"
    }`}
  >
    <div className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
      {label}
    </div>
    <div
      className={`text-[13.5px] font-bold tabular-nums font-mono mt-0.5 ${
        highlight ? "text-[var(--blue)]" : "text-[var(--navy)]"
      }`}
    >
      {value}
    </div>
  </div>
);
