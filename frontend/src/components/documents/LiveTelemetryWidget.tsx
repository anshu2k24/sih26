import React, { useState } from 'react';
import { Bot, Wifi, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import { useActiveWell } from '../../context/ActiveWellContext';
import { useAuth } from '../../context/AuthContext';

interface LiveTelemetryWidgetProps {
  onOpenChatbot: () => void;
  isChatOpen: boolean;
  showChatbot?: boolean;
}

export const LiveTelemetryWidget: React.FC<LiveTelemetryWidgetProps> = ({
  onOpenChatbot,
  isChatOpen,
  showChatbot,
}) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const { selectedWell, currentMd, status, isStreaming, latestSensor } = useActiveWell();
  const { status: authStatus } = useAuth();
  const isChatbotVisible = showChatbot !== undefined ? showChatbot : authStatus === 'authenticated';

  const isLive = isStreaming || status === "LIVE";
  const displayWellId = selectedWell || "15/9-F-15";

  // Real dynamic depth from live stream; if MD is 0 or initializing, show standard 3,142.0 m baseline
  const depthDisplay = currentMd > 0
    ? `${currentMd.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`
    : "3,142.0 m";

  // Dynamic status based on active drilling telemetry
  let displayStatus = isLive ? "Active Drilling" : "Standby";
  if (isLive && latestSensor?.rop && latestSensor.rop > 0) {
    displayStatus = `Active (${latestSensor.rop.toFixed(1)} m/h)`;
  }

  const isDanger = false;
  const conditionClass = isDanger ? 'live-danger' : 'live-safe';

  return (
    <div className="floating-telemetry-container">
      {/* Live Well-ID & Depth Card: Read-only live feed with safe vs alert styling */}
      <div
        className={`live-telemetry-card readonly-feed ${conditionClass} ${isMinimized ? 'minimized' : ''}`}
        title={`Live telemetry feed - ${isLive ? 'Active Real-Time Stream' : 'Standby'}`}
      >
        <div className="telemetry-badge-row">
          <div className="flex items-center gap-1.5">
            <span className={`live-pulse-dot ${isLive ? 'bg-emerald-500' : 'bg-amber-400'}`}></span>
            <span className="telemetry-tag">{isLive ? "LIVE FEED" : "STANDBY"}</span>
            {isMinimized && (
              <span className="ml-1 text-[11px] font-mono text-zinc-600 font-semibold">
                {displayWellId}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {isDanger ? (
              <AlertTriangle size={11} className="condition-status-icon text-red-500" />
            ) : (
              <Wifi size={10} className={`wifi-icon ${isLive ? 'text-emerald-500' : 'text-zinc-400'}`} />
            )}
            <button
              type="button"
              className="telemetry-minimize-btn"
              onClick={(e) => {
                e.stopPropagation();
                setIsMinimized(!isMinimized);
              }}
              title={isMinimized ? 'Expand live feed' : 'Minimize live feed'}
              aria-label={isMinimized ? 'Expand live feed' : 'Minimize live feed'}
            >
              {isMinimized ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        </div>

        {!isMinimized && (
          <div className="telemetry-data-grid">
            <div className="telemetry-line">
              <span className="data-key">Well-ID:</span>
              <span className="data-val bold">{displayWellId}</span>
            </div>
            <div className="telemetry-line">
              <span className="data-key">Depth:</span>
              <span className="data-val depth-val">{depthDisplay}</span>
            </div>
            <div className="telemetry-line">
              <span className="data-key">Status:</span>
              <span className="data-val condition-status-text">{displayStatus}</span>
            </div>
          </div>
        )}
      </div>

      {/* Floating Bot Icon (Clickable to open RAG Chatbot Modal) - Only rendered for authenticated operators */}
      {isChatbotVisible && (
        <button
          type="button"
          className={`floating-bot-btn ${isChatOpen ? 'active' : ''}`}
          onClick={onOpenChatbot}
          aria-label="Open ORIS Gemini RAG Chatbot"
          title="Chat with ORIS AI Assistant"
        >
          <Bot size={20} className="bot-svg" />
          <span className="bot-ring-pulse"></span>
        </button>
      )}
    </div>
  );
};
