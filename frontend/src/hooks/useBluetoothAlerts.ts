import { useState, useCallback, useRef } from 'react';
import { bleService, type BleAlert, type BleConnectionState } from '../services/bleService';
import { saveAlertToHistory } from '../services/storageService';
import { playAlertSound } from '../services/audioService';

function vibrate(pattern: number[]) {
  if ('vibrate' in navigator) {
    navigator.vibrate(pattern);
  }
}

export interface UseBluetoothAlertsOptions {
  onAlert?: (alert: BleAlert) => void;
}

export interface UseBluetoothAlertsReturn {
  connectionState: BleConnectionState;
  alerts: BleAlert[];
  activeAlert: BleAlert | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  dismissActiveAlert: () => void;
  clearHistory: () => void;
}

export function useBluetoothAlerts(options?: UseBluetoothAlertsOptions): UseBluetoothAlertsReturn {
  const [connectionState, setConnectionState] = useState<BleConnectionState>(() => ({
    lifecycle: bleService.isSupported() ? 'DISCONNECTED' : 'BLUETOOTH_UNAVAILABLE',
    supported: bleService.isSupported(),
    connected: false,
    error: !bleService.isSupported()
      ? !bleService.isSecureContext()
        ? 'Bluetooth requires a secure context (HTTPS) on supported browsers.'
        : 'Web Bluetooth is not supported in this browser.'
      : undefined,
  }));

  const [alerts, setAlerts] = useState<BleAlert[]>([]);
  const [activeAlert, setActiveAlert] = useState<BleAlert | null>(null);
  const alertQueueRef = useRef<BleAlert[]>([]);
  const showingRef = useRef(false);

  const pushAlert = useCallback(
    (alert: BleAlert) => {
      // Notify external subscriber (e.g. WorkerSafetyPage)
      if (options?.onAlert) {
        options.onAlert(alert);
      }

      // Save to local history
      saveAlertToHistory({
        id: alert.id,
        wellId: alert.zone ? `Zone ${alert.zone}` : 'Rig-Floor',
        md: 0,
        severity: alert.severity === 'INFO' ? 'LOW' : alert.severity,
        title: `${alert.type.replace(/_/g, ' ')} Alert`,
        description: alert.message,
        timestamp: alert.timestamp,
      });

      setAlerts((prev) => [alert, ...prev].slice(0, 200));

      // Queue for display
      alertQueueRef.current.push(alert);
      if (!showingRef.current) {
        showingRef.current = true;
        setActiveAlert(alertQueueRef.current[0]);
        // Haptic + audio feedback via Web Audio API synthesis
        if (alert.severity === 'CRITICAL' || alert.severity === 'HIGH') {
          vibrate([300, 100, 300, 100, 600]);
          playAlertSound(alert.severity);
        } else {
          vibrate([200]);
          playAlertSound('MEDIUM');
        }
      }
    },
    [options]
  );

  const handleDisconnect = useCallback(() => {
    setConnectionState((s) => ({
      ...s,
      lifecycle: 'DISCONNECTED',
      connected: false,
      deviceName: undefined,
    }));
  }, []);

  const connect = useCallback(async () => {
    setConnectionState((s) => ({
      ...s,
      lifecycle: 'CONNECTING',
      connected: false,
      error: undefined,
    }));

    const state = await bleService.connect(pushAlert, handleDisconnect);
    setConnectionState(state);
  }, [pushAlert, handleDisconnect]);

  const disconnect = useCallback(async () => {
    setConnectionState((s) => ({ ...s, lifecycle: 'DISCONNECTING' }));
    await bleService.disconnect();
    setConnectionState((s) => ({
      ...s,
      lifecycle: 'DISCONNECTED',
      connected: false,
      deviceName: undefined,
    }));
  }, []);

  const dismissActiveAlert = useCallback(() => {
    alertQueueRef.current.shift();
    if (alertQueueRef.current.length > 0) {
      setActiveAlert(alertQueueRef.current[0]);
      vibrate([100]);
    } else {
      showingRef.current = false;
      setActiveAlert(null);
    }
  }, []);

  const clearHistory = useCallback(() => {
    setAlerts([]);
  }, []);

  return {
    connectionState,
    alerts,
    activeAlert,
    connect,
    disconnect,
    dismissActiveAlert,
    clearHistory,
  };
}
