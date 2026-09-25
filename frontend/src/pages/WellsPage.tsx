import React, { useState, useMemo, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Search,
  Filter,
  Layers,
  MapPin,
  Radio,
  Play,
  Pause,
  Compass,
  ArrowRight,
  SlidersHorizontal,
  LayoutGrid,
  Table as TableIcon,
  CheckCircle2,
  Info,
  Droplets,
  Zap,
} from "lucide-react";
import { useActiveWell } from "../context/ActiveWellContext";
import type { WellItem } from "../types/api";
import { WellDetailDrawer } from "../components/wells/WellDetailDrawer";
import { StatusPill } from "../components/ui/primitives";

export const WellsPage: React.FC = () => {
  const { wellId: routeWellId } = useParams<{ wellId?: string }>();
  const navigate = useNavigate();

  const {
    wells,
    selectedWell,
    setSelectedWell,
    refreshWells,
    currentMd,
    isStreaming,
    startStream,
    pauseStream,
    status,
  } = useActiveWell();

  // Search, filter & view mode state
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [slotFilter, setSlotFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  // Selected well for slide-over drawer
  const [inspectingWell, setInspectingWell] = useState<WellItem | null>(null);

  useEffect(() => {
    refreshWells();
  }, []);

  // If a wellId is passed in the route URL, auto-inspect or select it
  useEffect(() => {
    if (routeWellId && wells.length > 0) {
      const decoded = decodeURIComponent(routeWellId);
      const match = wells.find(
        (w) => w.well_id.toLowerCase() === decoded.toLowerCase()
      );
      if (match) {
        setInspectingWell(match);
      }
    }
  }, [routeWellId, wells]);

  // Distinct slot list for filter dropdown
  const availableSlots = useMemo(() => {
    const slots = new Set<string>();
    wells.forEach((w) => {
      if (w.slot_name) slots.add(w.slot_name);
    });
    return Array.from(slots).sort();
  }, [wells]);

  // Filtered wells list
  const filteredWells = useMemo(() => {
    return wells.filter((w) => {
      // Text search
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        w.well_id.toLowerCase().includes(q) ||
        (w.name && w.name.toLowerCase().includes(q)) ||
        (w.slot_name && w.slot_name.toLowerCase().includes(q)) ||
        (w.operator && w.operator.toLowerCase().includes(q)) ||
        (w.field && w.field.toLowerCase().includes(q));

      // Category filter
      let matchesCategory = true;
      if (statusFilter === "ACTIVE") {
        matchesCategory = w.well_id === selectedWell;
      } else if (statusFilter === "PRODUCER") {
        matchesCategory = Boolean(
          (w.status && w.status.toLowerCase().includes("producer")) ||
          (w.name && w.name.toLowerCase().includes("producer"))
        );
      } else if (statusFilter === "INJECTOR") {
        matchesCategory = Boolean(
          (w.status && w.status.toLowerCase().includes("injector")) ||
          (w.name && w.name.toLowerCase().includes("injector"))
        );
      } else if (statusFilter === "OFFSET") {
        matchesCategory = Boolean(
          (w.status && w.status.toLowerCase().includes("offset")) ||
          (w.status && w.status.toLowerCase().includes("historical"))
        );
      } else if (statusFilter === "COMPLETED") {
        matchesCategory = Boolean(
          (w.status && (w.status.toUpperCase() === "COMPLETED" || w.status.toUpperCase().includes("COMPLETED"))) ||
          (w.status && w.status.toLowerCase().includes("drilled"))
        );
      } else if (statusFilter === "SUBSEA") {
        matchesCategory = Boolean(
          (w.status && w.status.toLowerCase().includes("subsea")) ||
          w.well_id.includes("19")
        );
      }

      // Slot filter
      const matchesSlot =
        slotFilter === "ALL" || w.slot_name === slotFilter;

      return matchesSearch && matchesCategory && matchesSlot;
    });
  }, [wells, searchTerm, statusFilter, slotFilter, selectedWell]);

  // Stream controls
  const handleToggleCurrentStream = async () => {
    if (isStreaming) {
      await pauseStream();
    } else {
      await startStream(selectedWell);
    }
  };

  const handleStartWellStream = async (wellId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedWell(wellId);
    await startStream(wellId);
    navigate("/live");
  };

  const handleSelectWell = (wellId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedWell(wellId);
  };

  const handleInspectWell = (well: WellItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setInspectingWell(well);
  };

  return (
    <div className="min-h-[calc(100vh-6rem)] bg-[var(--bg)] pb-16">
      <div className="max-w-[1500px] mx-auto px-5 sm:px-6 py-8 space-y-7">
        {/* ============================================================ */}
        {/* 1. HERO & ACTIVE STREAM CONTROLLER BAND                       */}
        {/* ============================================================ */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-2 border-b border-[var(--border)]">
          <div>
            <h1 className="font-headline text-[32px] sm:text-[38px] font-bold text-[var(--navy)] leading-none">
              Well Inventory &amp; Asset Management
            </h1>
          </div>

          {/* Active Well Status Pill & Stream Controller */}
          <div className="flex items-center gap-4 bg-white border border-[var(--border)] rounded-xl p-3 sm:px-5 sm:py-3.5 shadow-sm self-start lg:self-auto">
            <div className="relative">
              <Radio
                className={`w-5 h-5 ${
                  isStreaming ? "text-emerald-500 oris-pulse" : "text-slate-400"
                }`}
              />
            </div>
            <div className="min-w-[130px]">
              <div className="text-[9.5px] uppercase font-bold tracking-widest text-[var(--text-faint)]">
                Active Stream Wellbore
              </div>
              <div className="text-[15px] font-bold text-[var(--navy)] flex items-center gap-2 mt-0.5 font-mono">
                <span>{selectedWell}</span>
                <span className="text-[12px] font-normal text-[var(--text-muted)]">
                  ({currentMd > 0 ? `${currentMd.toFixed(1)}m` : "3000m"})
                </span>
              </div>
            </div>

            <span className="w-px h-8 bg-[var(--border)] hidden sm:block" />

            <button
              onClick={handleToggleCurrentStream}
              className={`px-4 py-2 rounded-lg text-[12px] font-bold transition-all flex items-center gap-2 shadow-sm cursor-pointer ${
                isStreaming
                  ? "bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                  : "bg-[var(--navy)] text-white hover:bg-[var(--blue)]"
              }`}
            >
              {isStreaming ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>PAUSE STREAM</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>START DRILLING</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ============================================================ */}
        {/* 2. OPERATIONAL SUMMARY METRICS STRIP (StatsStrip style)        */}
        {/* ============================================================ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <SummaryCard
            label="Wells Monitored"
            value={String(wells.length)}
            sub={wells.length > 0 ? "Across Volve PL 046 Field" : "Unable to reach backend"}
            icon={Layers}
            tone="#1d4ed8"
            tint="#eef4ff"
          />
          <SummaryCard
            label="Active Wellbore"
            value={selectedWell}
            sub={isStreaming ? `Drilling at ${currentMd.toFixed(1)} m MD` : "Ready on standby"}
            icon={Radio}
            tone="#0f8b8d"
            tint="#e7f7f5"
            dot={isStreaming ? "#10b981" : "#d6a84f"}
            mono
          />
          <SummaryCard
            label="Platform Slots"
            value={String(availableSlots.length > 0 ? availableSlots.length : 9)}
            sub="Structural conductors"
            icon={MapPin}
            tone="#b8801f"
            tint="#fff6e6"
          />
          <SummaryCard
            label="Gateway Cadence"
            value="1 Hz"
            sub={status === "LIVE" ? "WebSocket live stream" : "Backend gateway synced"}
            icon={Zap}
            tone="#1d4ed8"
            tint="#eaf3fb"
            dot="#10b981"
          />
        </div>

        {/* ============================================================ */}
        {/* 3. SEARCH, FILTERS & VIEW CONTROLS TOOLBAR                     */}
        {/* ============================================================ */}
        <div className="bg-white border border-[var(--border)] rounded-xl p-4 shadow-sm space-y-3.5">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--text-faint)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by well ID (e.g. 15/9-F-15), slot, operator..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[13.5px] text-[var(--navy)] placeholder:text-[var(--text-faint)] outline-none focus:bg-white focus:border-[var(--blue)] focus:ring-2 focus:ring-[rgba(29,78,216,0.12)] transition-all"
              />
            </div>

            {/* Right Controls: Slot Filter & View Toggle */}
            <div className="flex items-center gap-3 self-end md:self-auto">
              {/* Slot selector dropdown */}
              <div className="flex items-center gap-1.5 text-[12.5px] text-[var(--text-muted)]">
                <span className="hidden sm:inline">Slot:</span>
                <select
                  value={slotFilter}
                  onChange={(e) => setSlotFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[12.5px] font-semibold text-[var(--navy)] outline-none cursor-pointer hover:border-[var(--border-strong)]"
                >
                  <option value="ALL">All Slots</option>
                  {availableSlots.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* View mode toggle (Grid vs Table) */}
              <div className="flex items-center p-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
                <button
                  onClick={() => setViewMode("grid")}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    viewMode === "grid"
                      ? "bg-white text-[var(--navy)] shadow-xs"
                      : "text-[var(--text-faint)] hover:text-[var(--text)]"
                  }`}
                  title="Grid cards view"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode("table")}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    viewMode === "table"
                      ? "bg-white text-[var(--navy)] shadow-xs"
                      : "text-[var(--text-faint)] hover:text-[var(--text)]"
                  }`}
                  title="Dense table view"
                >
                  <TableIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border)]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-faint)] mr-1">
              Filter:
            </span>
            {[
              { id: "ALL", label: "All Wells", count: wells.length },
              { id: "ACTIVE", label: "Active Drilling", count: wells.filter(w => w.well_id === selectedWell).length },
              { id: "COMPLETED", label: "Completed / Parsed", count: wells.filter(w => w.status?.toUpperCase().includes("COMPLETED")).length },
              { id: "PRODUCER", label: "Producers" },
              { id: "INJECTOR", label: "Injectors" },
              { id: "OFFSET", label: "Historical Offsets" },
            ].map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-[var(--navy)] text-white shadow-xs"
                      : "bg-[var(--surface-2)] text-[var(--text-muted)] border border-transparent hover:border-[var(--border)] hover:text-[var(--text)]"
                  }`}
                >
                  {f.label}
                  {f.count !== undefined && (
                    <span
                      className={`ml-1.5 text-[10.5px] px-1.5 py-0.2 rounded-full ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {f.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ============================================================ */}
        {/* 4. WELLS INVENTORY (GRID CARDS OR TABLE VIEW)                */}
        {/* ============================================================ */}
        {filteredWells.length === 0 ? (
          <div className="bg-white border border-[var(--border)] rounded-xl p-12 text-center shadow-sm">
            <div className="w-12 h-12 grid place-items-center rounded-full bg-slate-100 text-[var(--text-faint)] mx-auto mb-3">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-[16px] font-bold text-[var(--navy)]">
              No wellbores match your filter
            </h3>
            <p className="text-[13px] text-[var(--text-muted)] mt-1 max-w-sm mx-auto">
              Try adjusting your search terms or clearing the status and platform slot filters.
            </p>
            <button
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("ALL");
                setSlotFilter("ALL");
              }}
              className="mt-4 px-4 py-2 rounded-lg text-[12.5px] font-bold text-white bg-[var(--navy)] hover:bg-[var(--blue)] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === "grid" ? (
          /* GRID CARDS VIEW */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredWells.map((w) => {
              const isActive = w.well_id === selectedWell;
              return (
                <div
                  key={w.well_id}
                  onClick={() => handleInspectWell(w)}
                  className={`group relative rounded-xl border bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-[2px] hover:shadow-[0_12px_32px_rgba(16,32,58,0.10)] cursor-pointer flex flex-col justify-between ${
                    isActive
                      ? "border-[var(--blue)] ring-2 ring-[rgba(29,78,216,0.15)]"
                      : "border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {/* Card Header */}
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
                          {w.slot_name || "Subsea Template A"}
                        </div>
                        <h3 className="font-headline text-[22px] font-bold text-[var(--navy)] tracking-tight font-mono mt-0.5 group-hover:text-[var(--blue)] transition-colors">
                          {w.well_id}
                        </h3>
                      </div>

                      {isActive ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 oris-pulse" />
                          {isStreaming ? "DRILLING" : "ACTIVE"}
                        </span>
                      ) : w.status?.toUpperCase().includes("COMPLETED") ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-300">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          COMPLETED
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {w.status || "Offset Well"}
                        </span>
                      )}
                    </div>

                    <div className="text-[12.5px] text-[var(--text-muted)] mt-1 truncate">
                      {w.name || `Volve Wellbore ${w.well_id}`}
                    </div>

                    {/* Technical Parameter Grid */}
                    <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-[var(--border)] text-[12px]">
                      <div>
                        <span className="text-[var(--text-faint)] block text-[10px] uppercase font-bold">
                          Operator
                        </span>
                        <span className="font-semibold text-[var(--navy)] truncate block">
                          {w.operator || "Equinor ASA"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-faint)] block text-[10px] uppercase font-bold">
                          Water Depth
                        </span>
                        <span className="font-semibold text-[var(--navy)] block">
                          {w.water_depth_m !== undefined && w.water_depth_m !== null
                            ? (w.water_depth_m === 0 ? "0 m (Onshore)" : `${w.water_depth_m} m`)
                            : (w.field?.toLowerCase().includes("onshore") || w.field?.toLowerCase().includes("assam") ? "0 m (Onshore)" : "N/A")}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-faint)] block text-[10px] uppercase font-bold">
                          Surface Latitude
                        </span>
                        <span className="font-mono text-[var(--navy)] block text-[11.5px]">
                          {w.latitude ? `${w.latitude.toFixed(4)}° N` : (w.well_id?.includes("15/9") ? "58.4417° N" : "N/A")}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-faint)] block text-[10px] uppercase font-bold">
                          Surface Longitude
                        </span>
                        <span className="font-mono text-[var(--navy)] block text-[11.5px]">
                          {w.longitude ? `${w.longitude.toFixed(4)}° E` : (w.well_id?.includes("15/9") ? "1.8878° E" : "N/A")}
                        </span>
                      </div>
                    </div>

                    {/* Active Telemetry Callout */}
                    {isActive && (
                      <div className="mt-3 p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 flex items-center justify-between text-[11.5px]">
                        <span className="text-[var(--blue)] font-semibold flex items-center gap-1.5">
                          <Radio className="w-3.5 h-3.5 text-emerald-500 oris-pulse" />
                          Live Measured Depth
                        </span>
                        <span className="font-mono font-bold text-[var(--navy)]">
                          {currentMd > 0 ? `${currentMd.toFixed(1)} m` : "3,000.0 m"}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Actions Footer */}
                  <div className="mt-5 pt-3.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
                    <button
                      onClick={(e) => handleInspectWell(w, e)}
                      className="text-[12px] font-semibold text-[var(--navy)] hover:text-[var(--blue)] flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>Technical Specs</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>

                    <div className="flex items-center gap-2">
                      {!isActive ? (
                        <button
                          onClick={(e) => handleSelectWell(w.well_id, e)}
                          className="px-3 py-1.5 rounded-md text-[11.5px] font-bold text-[var(--navy)] border border-[var(--border)] hover:border-[var(--blue)] hover:text-[var(--blue)] transition-colors cursor-pointer"
                        >
                          Select
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                          Active
                        </span>
                      )}

                      <button
                        onClick={(e) => handleStartWellStream(w.well_id, e)}
                        className={`px-3 py-1.5 rounded-md text-[11.5px] font-bold text-white transition-all flex items-center gap-1 shadow-xs cursor-pointer ${
                          isActive && isStreaming
                            ? "bg-red-600 hover:bg-red-700"
                            : "bg-[var(--navy)] hover:bg-[var(--blue)]"
                        }`}
                        title="Stream well in Live Telemetry"
                      >
                        {isActive && isStreaming ? (
                          <>
                            <Pause className="w-3 h-3 fill-current" />
                            <span>Live</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>Stream</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TABLE DIRECTORY VIEW */
          <div className="rounded-xl border border-[var(--border)] bg-white overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[var(--surface-2)] border-b border-[var(--border)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
                    <th className="py-3 px-4">Wellbore ID</th>
                    <th className="py-3 px-4">Slot</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Operator</th>
                    <th className="py-3 px-4">Field</th>
                    <th className="py-3 px-4">Coordinates</th>
                    <th className="py-3 px-4">Water Depth</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredWells.map((w) => {
                    const isActive = w.well_id === selectedWell;
                    return (
                      <tr
                        key={w.well_id}
                        onClick={() => handleInspectWell(w)}
                        className={`transition-colors cursor-pointer ${
                          isActive
                            ? "bg-blue-50/40 hover:bg-blue-50/70"
                            : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono font-bold text-[var(--navy)]">
                          <div className="flex items-center gap-2">
                            <MapPin className={`w-3.5 h-3.5 ${isActive ? "text-[var(--blue)]" : "text-slate-400"}`} />
                            <span>{w.well_id}</span>
                            {isActive && (
                              <span className="text-[9px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.2 rounded">
                                ACTIVE
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[var(--text-muted)] font-medium">
                          {w.slot_name || "Subsea"}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            {w.status || "Offset"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[var(--text-muted)]">
                          {w.operator || "Oil and Natural Gas Corporation Ltd."}
                        </td>
                        <td className="py-3.5 px-4 text-[var(--text-muted)]">
                          {w.field || "Volve"}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11.5px] text-[var(--text-muted)]">
                          {w.latitude ? `${w.latitude.toFixed(4)}°N, ${w.longitude?.toFixed(4)}°E` : (w.well_id?.includes("15/9") ? "58.44°N, 1.89°E" : "N/A")}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-[var(--navy)]">
                          {w.water_depth_m !== undefined && w.water_depth_m !== null
                            ? (w.water_depth_m === 0 ? "0 m (Onshore)" : `${w.water_depth_m} m`)
                            : (w.field?.toLowerCase().includes("onshore") || w.field?.toLowerCase().includes("assam") ? "0 m (Onshore)" : "N/A")}
                        </td>
                        <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            {!isActive && (
                              <button
                                onClick={(e) => handleSelectWell(w.well_id, e)}
                                className="px-2.5 py-1 rounded text-[11px] font-bold text-[var(--navy)] border border-[var(--border)] hover:border-[var(--blue)] hover:text-[var(--blue)] transition-colors cursor-pointer"
                              >
                                Select
                              </button>
                            )}

                            <button
                              onClick={(e) => handleStartWellStream(w.well_id, e)}
                              className={`px-3 py-1 rounded text-[11px] font-bold text-white transition-all flex items-center gap-1 cursor-pointer ${
                                isActive && isStreaming
                                  ? "bg-red-600 hover:bg-red-700"
                                  : "bg-[var(--navy)] hover:bg-[var(--blue)]"
                              }`}
                            >
                              {isActive && isStreaming ? "Pause" : "Stream"}
                            </button>

                            <button
                              onClick={(e) => handleInspectWell(w, e)}
                              className="p-1 rounded text-[var(--text-faint)] hover:text-[var(--blue)] hover:bg-slate-100 transition-colors cursor-pointer"
                              title="Inspect well details"
                            >
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Inspection Drawer */}
      <WellDetailDrawer
        well={inspectingWell}
        onClose={() => {
          setInspectingWell(null);
          // If we had a URL parameter, navigate back to /wells cleanly
          if (routeWellId) {
            navigate("/wells", { replace: true });
          }
        }}
      />
    </div>
  );
};

interface SummaryCardProps {
  label: string;
  value: string;
  sub: string;
  icon: React.FC<any>;
  tone: string;
  tint: string;
  dot?: string;
  mono?: boolean;
}

const SummaryCard: React.FC<SummaryCardProps> = ({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  tint,
  dot,
  mono,
}) => (
  <div className="p-5 rounded-xl bg-white border border-[var(--border)] shadow-sm hover:shadow-md transition-shadow">
    <div className="flex items-start gap-3.5">
      <span
        className="w-10 h-10 grid place-items-center rounded-lg border shrink-0"
        style={{ background: tint, borderColor: `${tone}33`, color: tone }}
      >
        <Icon className="w-5 h-5" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <div
          className={`text-[24px] sm:text-[26px] font-extrabold text-[var(--navy)] leading-none tracking-tight truncate ${
            mono ? "font-mono" : ""
          }`}
        >
          {value}
        </div>
        <div className="mt-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
          {label}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)] truncate">
          {dot && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: dot }} />}
          <span className="truncate">{sub}</span>
        </div>
      </div>
    </div>
  </div>
);
