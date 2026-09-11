import React from "react";
import { useNavigate } from "react-router-dom";
import { useActiveWell } from "../context/ActiveWellContext";
import { NearbyWellsMap } from "../components/map/NearbyWellsMap";
import { MapPin, ChevronDown } from "lucide-react";

export const MapPage: React.FC = () => {
  const { wells, selectedWell, setSelectedWell } = useActiveWell();
  const navigate = useNavigate();

  return (
    <div className="min-h-[calc(100vh-6rem)] bg-[var(--bg)]">
      <div className="max-w-[1500px] mx-auto px-5 sm:px-6 py-7 space-y-6">
        {/* ORIS Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--blue)] mb-1">
              Geospatial Intelligence System
            </div>
            <h1 className="font-headline text-[30px] sm:text-[34px] font-bold text-[var(--navy)] leading-none">
              Nearby Wells Spatial Map
            </h1>
            <p className="text-[13.5px] text-[var(--text-muted)] mt-1.5">
              Interactive MapLibre GL visualization · Real Equinor Volve surface coordinates &amp; dynamic Haversine proximity
            </p>
          </div>

          {/* Active Well Context Selector */}
          <div className="flex items-center gap-3 bg-white border border-[var(--border)] rounded-lg px-4 py-2 shadow-sm">
            <MapPin className="w-4 h-4 text-[var(--blue)] shrink-0" />
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-faint)]">
                Active Well
              </div>
              <div className="relative inline-flex items-center">
                <select
                  value={selectedWell}
                  onChange={(e) => setSelectedWell(e.target.value)}
                  className="appearance-none pr-6 font-bold text-[14px] text-[var(--navy)] bg-transparent outline-none cursor-pointer"
                >
                  {wells.map((w) => (
                    <option key={w.well_id} value={w.well_id}>
                      {w.well_id}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--blue)] absolute right-0 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* Real Interactive Map Component with Multiple Layers */}
        <div className="rounded-xl overflow-hidden border border-[var(--border)] shadow-[0_4px_24px_rgba(16,32,58,0.08)] bg-white p-2">
          <NearbyWellsMap
            wells={wells}
            selectedWell={selectedWell}
            onSelectWell={(wId) => setSelectedWell(wId)}
            onOpenIntelligence={(wId) => navigate(`/wells/${encodeURIComponent(wId)}`)}
          />
        </div>
      </div>
    </div>
  );
};
