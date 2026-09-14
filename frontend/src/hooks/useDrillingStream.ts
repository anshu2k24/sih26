/**
 * useDrillingStream — manages dedicated WebSocket telemetry connection for a well.
 * Implements strict connection lifecycle state machine and duplicate socket protection.
 * Telemetry and alerts do NOT trigger socket recreation.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { getWsUrl } from '../services/serverConfig';
import { loadWorkerProfile } from '../services/storageService';

export interface SensorReading {
  md: number;
  tvd?: number | null;
  rop?: number | null;
  wob?: number | null;
  rpm?: number | null;
  torque?: number | null;
  spp?: number | null;
  flow_in?: number | null;
  mud_density?: number | null;
  timestamp: string;
}

export interface MlStatus {
  status: string;
  is_blocked: boolean;
  gate_reason: string;
  risk_score?: number | null;
  features_constructed?: number;
}

export interface DrillAlert {
  id: string;
  wellId: string;
  md: number;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  timestamp: Date;
  acknowledged?: boolean;
  ackType?: 'SERVER_CONFIRMED' | 'LOCAL_ONLY';
}

export type WsLifecycleState =
  | 'IDLE'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DISCONNECTING'
  | 'DISCONNECTED'
  | 'ERROR';

export type WsStatus = 'connecting' | 'live' | 'paused' | 'disconnected';

interface UseDrillingStreamOptions {
  wellId: string;
  onHighAlert: (alert: DrillAlert) => void;
}

export function useDrillingStream({ wellId, onHighAlert }: UseDrillingStreamOptions) {
  const [lifecycle, setLifecycle] = useState<WsLifecycleState>('IDLE');
  const [wsStatus, setWsStatus] = useState<WsStatus>('connecting');
  const [latest, setLatest] = useState<SensorReading | null>(null);
  const [currentMd, setCurrentMd] = useState<number>(0);
  const [mlState, setMlState] = useState<MlStatus | null>(null);
  const [history, setHistory] = useState<SensorReading[]>([]);
  const [speed, setSpeed] = useState<number>(50.0);

  // References to isolate connection lifecycle from high-frequency telemetry updates
  const wsRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef<number>(0);
  const intentionalCloseRef = useRef<boolean>(false);
  const stableTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onHighAlertRef = useRef(onHighAlert);
  onHighAlertRef.current = onHighAlert;

  const currentMdRef = useRef<number>(0);

  /**
   * Safely closes existing socket and tears down listeners.
   * Guarantees duplicate socket protection for a well.
   */
  const cleanupExistingSocket = useCallback((isIntentional: boolean) => {
    intentionalCloseRef.current = isIntentional;

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (stableTimerRef.current) {
      clearTimeout(stableTimerRef.current);
      stableTimerRef.current = null;
    }

    if (wsRef.current) {
      const socket = wsRef.current;
      wsRef.current = null;
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;

      if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
        setLifecycle('DISCONNECTING');
        try {
          socket.close(1000, isIntentional ? 'switch_or_unmount' : 'reconnect');
        } catch (_) {
          /* ignore */
        }
      }
    }
  }, []);

  /**
   * Connects to WebSocket with exponential backoff on abnormal termination.
   * Connection identity depends STRICTLY on wellId.
   */
  const connect = useCallback(async () => {
    cleanupExistingSocket(false);

    if (!wellId || !wellId.trim()) {
      setLifecycle('IDLE');
      setWsStatus('disconnected');
      return;
    }

    setLifecycle('CONNECTING');
    setWsStatus('connecting');

    const encodedWell = encodeURIComponent(wellId);
    let url = `${getWsUrl()}/api/ws/wells/${encodedWell}`;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        url += `?token=${encodeURIComponent(session.access_token)}`;
      } else {
        const prof = loadWorkerProfile();
        const tok = prof?.workerId || 'MobileWorker';
        url += `?token=${encodeURIComponent(tok)}`;
      }
    } catch {
      const prof = loadWorkerProfile();
      const tok = prof?.workerId || 'MobileWorker';
      url += `?token=${encodeURIComponent(tok)}`;
    }

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
      wsRef.current = ws;
    } catch (err) {
      setLifecycle('ERROR');
      setWsStatus('disconnected');
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      if (wsRef.current !== ws) return; // Stale instance check
      setLifecycle('CONNECTED');
      setWsStatus('live');

      // Reset exponential backoff after 5 seconds of stable connectivity
      if (stableTimerRef.current) clearTimeout(stableTimerRef.current);
      stableTimerRef.current = setTimeout(() => {
        retryCountRef.current = 0;
      }, 5000);
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setLifecycle('ERROR');
      setWsStatus('disconnected');
    };

    ws.onclose = (event) => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      setLifecycle('DISCONNECTED');
      setWsStatus('disconnected');

      // Controlled reconnect: do NOT reconnect on normal intentional closure
      if (!intentionalCloseRef.current && event.code !== 1000) {
        scheduleReconnect();
      }
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      try {
        const msg = JSON.parse(event.data as string);

        if (msg.type === 'stream_status' && msg.data) {
          if (msg.data.speed != null) setSpeed(msg.data.speed);
          if (typeof msg.data.current_md === 'number' && msg.data.current_md > 0) {
            currentMdRef.current = msg.data.current_md;
            setCurrentMd(msg.data.current_md);
          }
          if (msg.data.status === 'PAUSED' || msg.data.is_streaming === false) {
            setWsStatus('paused');
          } else if (msg.data.status === 'LIVE' || msg.data.is_streaming === true) {
            setWsStatus('live');
          }
        }

        if (msg.type === 'alert_acknowledged' && msg.data) {
          window.dispatchEvent(new CustomEvent('worker:alert_acknowledged', { detail: msg.data }));
        }

        if (msg.type === 'sensor_update' && msg.data) {
          const rec = msg.data as SensorReading;
          setLatest(rec);
          if (typeof rec.md === 'number' && rec.md > 0) {
            currentMdRef.current = rec.md;
            setCurrentMd(rec.md);
          }
          setHistory((prev) => {
            const next = [...prev, rec];
            return next.length > 200 ? next.slice(-200) : next;
          });
        }

        if (msg.type === 'ml_update' && msg.data) {
          const ml = msg.data as MlStatus;
          setMlState(ml);
        }

        if (msg.type === 'alert_created' && msg.data) {
          const a = msg.data;
          const sev = (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(a.severity)
            ? a.severity
            : 'HIGH') as DrillAlert['severity'];

          // Preserve authoritative backend alert ID
          const alertId = a.alert_id || a.id || `temp-backend-${Date.now()}`;
          const alertMd = (typeof a.current_md === 'number' && a.current_md > 0)
            ? a.current_md
            : currentMdRef.current;

          onHighAlertRef.current({
            id: alertId,
            wellId: a.well_id || wellId,
            md: alertMd,
            severity: sev,
            title: a.title ?? 'Drilling Hazard Alert',
            description: a.description ?? a.message ?? '',
            timestamp: new Date(a.created_at ?? Date.now()),
          });
        }
      } catch {
        /* ignore parse errors */
      }
    };
  }, [wellId, cleanupExistingSocket]);

  /**
   * Bounded exponential backoff: 3s -> 6s -> 12s -> 24s -> 30s maximum
   */
  const scheduleReconnect = useCallback(() => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    const delay = Math.min(3000 * Math.pow(2, retryCountRef.current), 30000);
    retryCountRef.current += 1;

    retryTimerRef.current = setTimeout(() => {
      connect();
    }, delay);
  }, [connect]);

  // Establish single active WebSocket connection on wellId change
  useEffect(() => {
    connect();
    return () => {
      cleanupExistingSocket(true);
    };
  }, [connect, cleanupExistingSocket]);

  return {
    lifecycle,
    wsStatus,
    latest,
    mlState,
    history,
    speed,
    currentMd,
  };
}
