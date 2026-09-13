import React from "react";
import { useNavigate } from "react-router-dom";
import { useActiveWell } from "../context/ActiveWellContext";
import { NearbyWellsMap } from "../components/map/NearbyWellsMap";

export const MapPage: React.FC = () => {
  const { wells, selectedWell, setSelectedWell } = useActiveWell();
  const navigate = useNavigate();

  return (
    <div className="min-h-[calc(100vh-6rem)] bg-[var(--bg)]">
      <div className="max-w-[1600px] mx-auto px-5 sm:px-6 py-7">
        <NearbyWellsMap
          wells={wells}
          selectedWell={selectedWell}
          onSelectWell={(wId) => setSelectedWell(wId)}
          onOpenIntelligence={(wId) => navigate(`/wells/${encodeURIComponent(wId)}`)}
        />
      </div>
    </div>
  );
};
