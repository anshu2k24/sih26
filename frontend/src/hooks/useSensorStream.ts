import { useState, useEffect, useRef, useCallback } from "react";
import type { SensorRecord, StreamConnectionStatus, IncidentFeedRow } from "../types/sensor";
import type { MLStatusState } from "../types/ml";
import type { WSEventMessage } from "../types/api";
import { fetchWellState, fetchSensorHistory, startStreamApi, pauseStreamApi, resetStreamApi } from "../services/api";
import { supabase } from "../lib/supabase";

const WS_BASE_URL =
  import.meta.env.VITE_WS_BASE_URL ||
  (typeof window !== "undefined"
    ? (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
        ? "ws://localhost:8000"
        : "wss://ertmac-backend.onrender.com")
    : "ws://localhost:8000");

const MAX_HISTORY = 2000;

export function useSensorStream(selectedWell: string) {
  const [status, setStatus] = useState<StreamConnectionStatus>("STREAM DISCONNECTED");
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const [speed, setSpeedState] = useState<number>(50);
  const [currentMd, setCurrentMd] = useState<number>(0);
  const [tvd, setTvd] = useState<number | null>(null);
  const [lastTimestamp, setLastTimestamp] = useState<string>("N/A");
  const [samplesReceived, setSamplesReceived] = useState<number>(0);
  const [latestSensor, setLatestSensor] = useState<SensorRecord | null>(null);
  const [history, setHistory] = useState<SensorRecord[]>([]);
  const [incidentFeed, setIncidentFeed] = useState<IncidentFeedRow[]>([]);
  const incidentRowIdRef = useRef<number>(0);
  const latestMlRef = useRef<MLStatusState>({
    status: "ML_NOT_READY",
    is_blocked: true,
    gate_reason: "Initializing stream listener...",
    risk_score: null,
    features_constructed: 0,
  });
  const [mlState, setMlState] = useState<MLStatusState>({
    status: "ML_NOT_READY",
    is_blocked: true,
    gate_reason: "Initializing stream listener...",
    risk_score: null,
    features_constructed: 0,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  // Tracks whether the user explicitly paused — prevents loadInitialState race from overwriting it
  const userPausedRef = useRef<boolean>(false);
  // Liveness watchdog: a WebSocket can go silently dead (e.g. the backend process
  // restarts without sending a clean close frame) without ever firing onclose/onerror,
  // leaving the UI showing a frozen depth even though nothing is "paused". Track the
  // last time ANY message arrived and force a reconnect if it goes stale while we
  // believe we should be actively streaming.
  const lastMessageAtRef = useRef<number>(Date.now());
  const isStreamingRef = useRef<boolean>(false);
  const samplesReceivedRef = useRef<number>(0);

  // Fetch initial REST state and history on well change (no streaming status — that comes from WS onopen)
  const loadInitialState = useCallback(async (wellId: string) => {
    const initialState = await fetchWellState(wellId);
    if (initialState && initialState.well_id === wellId) {
      if (samplesReceivedRef.current === 0) {
        setCurrentMd(initialState.current_md);
        setTvd(initialState.tvd || null);
        setSamplesReceived(initialState.samples_received);
        setLatestSensor(initialState.latest_sensor);
      }
      setLastTimestamp(initialState.last_timestamp || "N/A");
      if (typeof initialState.speed === "number" && initialState.speed > 0) {
        setSpeedState(initialState.speed);
      }
      if (initialState.ml) {
        setMlState(initialState.ml);
        latestMlRef.current = initialState.ml;
      }
    }

    // NOTE: fetchStreamStatusApi is intentionally NOT called here.
    // isStreaming is driven exclusively by ws.onopen (start) and pauseStream() (pause).
    // Calling fetchStreamStatusApi here creates a race condition that overwrites user-initiated pauses.

    const initialHistory = await fetchSensorHistory(wellId);
    if (initialHistory && initialHistory.length > 0 && (!initialHistory[0].well_id || initialHistory[0].well_id === wellId)) {
      setHistory(initialHistory);
      // Populate incident feed from initial history if not already populated for this well
      setIncidentFeed((prev) => {
        if (prev.length > 0) return prev;
        const currentScore = initialState?.ml?.risk_score ?? null;
        const currentStatus = initialState?.ml?.status;
        const rows: IncidentFeedRow[] = initialHistory.map((rec, idx) => {
          const isLatest = idx === initialHistory.length - 1;
          const score = isLatest ? currentScore : null;
          const isAnomaly = score != null && score >= 0.5;
          const verdict: IncidentFeedRow["verdict"] = isLatest
            ? currentStatus === "SUCCESS"
              ? (isAnomaly ? "ANOMALY" : "NORMAL")
              : "NORMAL"
            : "NORMAL";
          return {
            id: idx,
            md: rec.md,
            ts: rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString() : "—",
            rop: rec.rop,
            wob: rec.wob,
            spp: rec.spp,
            torque: rec.torque,
            rpm: rec.rpm,
            flow: rec.flow_in,
            verdict,
            riskScore: score,
          };
        }).reverse();
        incidentRowIdRef.current = initialHistory.length;
        return rows;
      });
    } else {
      setHistory([]);
      setIncidentFeed([]);
    }
  }, []);

  useEffect(() => {
    isStreamingRef.current = isStreaming;
  }, [isStreaming]);

  useEffect(() => {
    let isSubscribed = true;
    let isIntentionalClose = false;

    setStatus("CONNECTING");
    setIsStreaming(false);  // Reset on every well change — ws.onopen will set it back to true
    userPausedRef.current = false; // Reset intentional-pause protection on well change
    sessionStorage.removeItem('ertmac_stream_paused'); // Clear persisted pause on well switch (new well auto-starts)
    // Immediately clear telemetry from previous well for instant, clean transition
    setHistory([]);
    setIncidentFeed([]);
    incidentRowIdRef.current = 0;
    setLatestSensor(null);
    setCurrentMd(0);
    setTvd(null);
    setSamplesReceived(0);
    setLastTimestamp("N/A");
    setMlState({
      status: "ML_NOT_READY",
      is_blocked: true,
      gate_reason: `Initializing stream listener for ${selectedWell}...`,
      risk_score: null,
      features_constructed: 0,
    });

    loadInitialState(selectedWell);

    const connectWebSocket = async () => {
      // Clear any pending reconnect timers
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      // Close existing socket cleanly without triggering error reconnect loop
      if (wsRef.current) {
        isIntentionalClose = true;
        wsRef.current.close(1000, "Switching well or refreshing session");
        wsRef.current = null;
      }

      const encodedWell = encodeURIComponent(selectedWell);
      let wsUrl = `${WS_BASE_URL}/api/ws/wells/${encodedWell}`;

      try {
        let session = (await supabase.auth.getSession()).data.session;
        if (!session?.access_token && import.meta.env.VITE_SUPABASE_URL) {
          const refreshed = await supabase.auth.refreshSession();
          session = refreshed.data?.session || null;
        }
        if (session?.access_token) {
          wsUrl += `?token=${encodeURIComponent(session.access_token)}`;
        } else {
          wsUrl += `?token=MobileWorker`;
        }
      } catch (err) {
        console.warn("[WebSocket] Could not retrieve Supabase session:", err);
      }

      if (!isSubscribed) return;

      isIntentionalClose = false;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      lastMessageAtRef.current = Date.now(); // don't judge staleness before this socket has had a chance

      ws.onopen = () => {
        if (!isSubscribed) return;
        lastMessageAtRef.current = Date.now();
        // Don't auto-start if the user explicitly paused (survives page refresh via sessionStorage)
        const isPersistentlyPaused = sessionStorage.getItem('ertmac_stream_paused') === '1';
        if (userPausedRef.current || isPersistentlyPaused) {
          setStatus("LIVE");
          setIsStreaming(false);
          return;
        }
        console.log(`[WebSocket] Connected for well '${selectedWell}'`);
        setStatus("LIVE");
        // Auto-start stream immediately on connect — no button click required.
        // Explicitly pin speed to the default (1x) rather than omitting it: the
        // backend's stream client keeps whatever speed a previous session last
        // set, so leaving this blank silently inherited a stale (often 50x)
        // speed on every fresh connect/reload instead of the intended default.
        startStreamApi(selectedWell, 1).then((ok) => {
          if (ok && isSubscribed && !userPausedRef.current) setIsStreaming(true);
        }).catch(() => {});
      };

      ws.onmessage = (event) => {
        if (!isSubscribed) return;
        lastMessageAtRef.current = Date.now();
        try {
          const msg: WSEventMessage = JSON.parse(event.data);

          if (msg.type === "sensor_update" && msg.data) {
            const rec: SensorRecord = msg.data;
            // Ignore residual packets from prior wells
            if (rec.well_id && rec.well_id !== selectedWell) {
              return;
            }

            setLatestSensor(rec);
            setCurrentMd(rec.md);
            if (rec.tvd !== undefined) setTvd(rec.tvd);
            if (rec.timestamp) setLastTimestamp(rec.timestamp);

            samplesReceivedRef.current += 1;
            setSamplesReceived((prev) => prev + 1);

            // Append strictly emitted record to history
            setHistory((prev) => {
              if (prev.length > 0 && prev[0].well_id && prev[0].well_id !== rec.well_id) {
                return [rec];
              }
              if (prev.length > 0 && rec.md < prev[prev.length - 1].md) {
                return [rec];
              }
              const updated = [...prev, rec];
              return updated.length > MAX_HISTORY ? updated.slice(updated.length - MAX_HISTORY) : updated;
            });

            // Append strictly emitted record to incident feed (newest first, retain all from start)
            setIncidentFeed((prev) => {
              if (prev.length > 0 && rec.md < prev[0].md) {
                // Stream reset
                return [{
                  id: incidentRowIdRef.current++,
                  md: rec.md,
                  ts: rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString() : "—",
                  rop: rec.rop,
                  wob: rec.wob,
                  spp: rec.spp,
                  torque: rec.torque,
                  rpm: rec.rpm,
                  flow: rec.flow_in,
                  verdict: "NORMAL",
                  riskScore: null,
                }];
              }
              const ml = latestMlRef.current;
              const isAnomaly = ml.risk_score != null && ml.risk_score >= 0.5;
              const verdict: IncidentFeedRow["verdict"] =
                ml.status === "SUCCESS"
                  ? (isAnomaly ? "ANOMALY" : "NORMAL")
                  : "LOADING";
              const newRow: IncidentFeedRow = {
                id: incidentRowIdRef.current++,
                md: rec.md,
                ts: rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString() : "—",
                rop: rec.rop,
                wob: rec.wob,
                spp: rec.spp,
                torque: rec.torque,
                rpm: rec.rpm,
                flow: rec.flow_in,
                verdict,
                riskScore: ml.risk_score ?? null,
              };
              return [newRow, ...prev];
            });
          } else if (msg.type === "ml_update" && msg.data) {
            setMlState(msg.data);
            latestMlRef.current = msg.data;
            setIncidentFeed((prev) => {
              if (prev.length === 0) return prev;
              const isAnomaly = msg.data.risk_score != null && msg.data.risk_score >= 0.5;
              const verdict: IncidentFeedRow["verdict"] =
                msg.data.status === "SUCCESS"
                  ? (isAnomaly ? "ANOMALY" : "NORMAL")
                  : "LOADING";
              const top = {
                ...prev[0],
                verdict,
                riskScore: msg.data.risk_score ?? prev[0].riskScore,
              };
              return [top, ...prev.slice(1)];
            });
          } else if (msg.type === "alert_created" && msg.data) {
            // Dispatch custom DOM event so AlertsPage and LiveTelemetry popovers show it
            window.dispatchEvent(new CustomEvent("ertmac:alert_created", { detail: msg.data }));
            // Dispatch toast event for global notification
            window.dispatchEvent(new CustomEvent("ertmac:toast", {
              detail: {
                severity: msg.data.severity,
                title: msg.data.title,
                description: `Well ${msg.data.well_id} @ MD ${msg.data.current_md?.toFixed(1)}m`,
              }
            }));
          } else if (msg.type === "alert_acknowledged" && msg.data) {
            window.dispatchEvent(new CustomEvent("ertmac:alert_acknowledged", { detail: msg.data }));
          } else if (msg.type === "stream_status" && msg.data) {
            if (typeof msg.data.is_streaming === "boolean") {
              setIsStreaming(msg.data.is_streaming);
              userPausedRef.current = !msg.data.is_streaming;
            }
            if (msg.data.status) {
              setStatus(msg.data.status === "PAUSED" ? "STREAM DISCONNECTED" : "LIVE");
            }
            if (typeof msg.data.speed === "number" && msg.data.speed > 0) {
              setSpeedState(msg.data.speed);
            }
            // Reset (and any other explicit state push) carries the authoritative
            // md/sample count — apply it so the UI reflects it immediately instead
            // of waiting for the next sensor_update (which won't arrive until the
            // user clicks Start Drilling again after a reset).
            if (typeof msg.data.current_md === "number") setCurrentMd(msg.data.current_md);
            if (typeof msg.data.samples_received === "number") setSamplesReceived(msg.data.samples_received);
            if (msg.data.current_md === 0) {
              setHistory([]);
              setIncidentFeed([]);
              incidentRowIdRef.current = 0;
            }
          }
        } catch (err) {
          console.error("Error parsing WebSocket message:", err);
        }
      };

      ws.onerror = () => {
        if (!isSubscribed) return;
        setStatus("STREAM DISCONNECTED");
      };

      ws.onclose = (event) => {
        if (!isSubscribed || isIntentionalClose) return;
        setStatus("STREAM DISCONNECTED");
        setMlState((prev) => ({
          ...prev,
          status: "ML_NOT_READY",
          is_blocked: true,
          gate_reason: "Application WebSocket disconnected.",
        }));

        // Only schedule reconnect if closed unexpectedly and still subscribed
        if (event.code !== 1000 && !reconnectTimerRef.current) {
          reconnectTimerRef.current = window.setTimeout(async () => {
            reconnectTimerRef.current = null;
            if (isSubscribed) {
              try {
                await supabase.auth.refreshSession();
              } catch {
                // Non-blocking
              }
              connectWebSocket();
            }
          }, 3000);
        }
      };
    };

    connectWebSocket();

    // Liveness watchdog — see lastMessageAtRef declaration above. Runs independently
    // of onclose/onerror, which never fire for a connection that goes silently dead
    // (e.g. a backend restart that didn't send a clean close frame).
    const watchdog = window.setInterval(() => {
      if (isStreamingRef.current && Date.now() - lastMessageAtRef.current > 12000) {
        console.warn("[WebSocket] No messages received in 12s while streaming — forcing reconnect.");
        wsRef.current?.close(4000, "Stale connection watchdog");
      }
    }, 5000);

    return () => {
      isSubscribed = false;
      isIntentionalClose = true;
      clearInterval(watchdog);
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close(1000, "Component unmounted");
        wsRef.current = null;
      }
    };
  }, [selectedWell, loadInitialState]);

  const startStream = useCallback(async (wellId?: string, speedParam?: number) => {
    const targetWell = wellId || selectedWell;
    const targetSpeed = speedParam !== undefined ? speedParam : speed;
    userPausedRef.current = false; // User explicitly starting — clear pause protection
    sessionStorage.removeItem('ertmac_stream_paused'); // Clear persisted pause
    setIsStreaming(true);
    if (speedParam !== undefined) {
      setSpeedState(speedParam);
    }
    const ok = await startStreamApi(targetWell, targetSpeed);
    if (!ok) {
      setIsStreaming(false);
    }
    return ok;
  }, [selectedWell, speed]);

  const pauseStream = useCallback(async () => {
    userPausedRef.current = true; // User explicitly paused — protect from being overwritten
    sessionStorage.setItem('ertmac_stream_paused', '1'); // Persist across page refresh
    setIsStreaming(false);
    const ok = await pauseStreamApi();
    if (!ok) {
      userPausedRef.current = false;
      sessionStorage.removeItem('ertmac_stream_paused');
      setIsStreaming(true);
    }
    return ok;
  }, []);

  const setSpeed = useCallback(async (newSpeed: number) => {
    setSpeedState(newSpeed);
    return await startStream(selectedWell, newSpeed);
  }, [startStream, selectedWell]);

  const resetStream = useCallback(async (startMd: number = 0.0) => {
    userPausedRef.current = false;
    sessionStorage.removeItem('ertmac_stream_paused');

    const resetRec: SensorRecord = {
      well_id: selectedWell,
      timestamp: new Date().toISOString(),
      md: startMd,
      tvd: Number((startMd * 0.89).toFixed(2)),
      rop: 28.5,
      wob: 8.5,
      rpm: 125.0,
      torque: 24.5,
      hookload: 124.0,
      spp: 15000.0,
      flow_in: 2100.0,
      mud_density: 11.1,
    };

    setLatestSensor(resetRec);
    setCurrentMd(startMd);
    setTvd(Number((startMd * 0.89).toFixed(2)));
    samplesReceivedRef.current = 0;
    setSamplesReceived(0);
    setHistory([resetRec]);
    setIncidentFeed([]);
    incidentRowIdRef.current = 0;
    setIsStreaming(true);
    setSpeedState(1);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({ action: "reset", start_md: startMd }));
      } catch (err) {
        console.warn("[WebSocket] Could not send reset action:", err);
      }
    }

    const ok = await resetStreamApi(selectedWell, startMd);
    if (ok) {
      setIsStreaming(true);
    }
    return ok;
  }, [selectedWell]);

  return {
    status,
    isStreaming,
    speed,
    setSpeed,
    startStream,
    pauseStream,
    resetStream,
    currentMd,
    tvd,
    lastTimestamp,
    samplesReceived,
    latestSensor,
    history,
    incidentFeed,
    mlState,
  };
}
