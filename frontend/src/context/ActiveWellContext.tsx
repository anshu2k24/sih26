import React, { createContext, useContext, useState, useEffect } from "react";
import type { WellItem } from "../types/api";
import type { SensorRecord, StreamConnectionStatus, IncidentFeedRow } from "../types/sensor";
import type { MLStatusState } from "../types/ml";
import { fetchWells } from "../services/api";
import { useSensorStream } from "../hooks/useSensorStream";

interface ActiveWellContextType {
  wells: WellItem[];
  selectedWell: string;
  setSelectedWell: (wellId: string) => void;
  refreshWells: () => Promise<void>;
  status: StreamConnectionStatus;
  isStreaming: boolean;
  speed: number;
  setSpeed: (speed: number) => Promise<boolean>;
  startStream: (wellId?: string, speed?: number) => Promise<boolean>;
  pauseStream: () => Promise<boolean>;
  resetStream: (startMd?: number) => Promise<boolean>;
  currentMd: number;
  tvd: number | null;
  lastTimestamp: string;
  samplesReceived: number;
  latestSensor: SensorRecord | null;
  history: SensorRecord[];
  incidentFeed: IncidentFeedRow[];
  mlState: MLStatusState;
}

const ActiveWellContext = createContext<ActiveWellContextType | undefined>(undefined);

export const ActiveWellProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [wells, setWells] = useState<WellItem[]>([]);
  const [selectedWell, _setSelectedWell] = useState<string>("15/9-F-15");

  const setSelectedWell = (wellId: string) => {
    if (!wellId || wellId === selectedWell) return;
    _setSelectedWell(wellId);
  };

  const refreshWells = async () => {
    try {
      const data = await fetchWells();
      console.log(`[ActiveWellContext] Refreshed wells: ${data.length}`);
      setWells(data);
      if (data.length > 0 && !data.some((w) => w.well_id === selectedWell)) {
        setSelectedWell(data[0].well_id);
      }
    } catch (e) {
      console.error("[ActiveWellContext] Failed to refresh wells:", e);
    }
  };

  useEffect(() => {
    refreshWells();
  }, []);

  const streamState = useSensorStream(selectedWell);

  return (
    <ActiveWellContext.Provider
      value={{
        wells,
        selectedWell,
        setSelectedWell,
        refreshWells,
        ...streamState,
      }}
    >
      {children}
    </ActiveWellContext.Provider>
  );
};

export const useActiveWell = (): ActiveWellContextType => {
  const context = useContext(ActiveWellContext);
  if (!context) {
    throw new Error("useActiveWell must be used within an ActiveWellProvider");
  }
  return context;
};
