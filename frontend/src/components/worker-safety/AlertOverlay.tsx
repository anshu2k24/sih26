import type { BleAlert } from '../../services/bleService';
import '../../styles/alertoverlay.css';

const SEVERITY_CONFIG = {
  CRITICAL: { bg: '#7f1d1d', border: '#ef4444', glow: '#ef4444', icon: '🚨', label: 'CRITICAL' },
  HIGH:     { bg: '#78350f', border: '#f97316', glow: '#f97316', icon: '⚠️', label: 'HIGH' },
  MEDIUM:   { bg: '#713f12', border: '#eab308', glow: '#eab308', icon: '⚡', label: 'MEDIUM' },
  LOW:      { bg: '#1e3a5f', border: '#3b82f6', glow: '#3b82f6', icon: 'ℹ️', label: 'LOW' },
  INFO:     { bg: '#064e3b', border: '#10b981', glow: '#10b981', icon: '✅', label: 'ALL CLEAR' },
};

const TYPE_LABELS: Record<BleAlert['type'], string> = {
  EVACUATION:        'EVACUATE NOW',
  GAS_LEAK:          'GAS LEAK DETECTED',
  FIRE:              'FIRE ALERT',
  MEDICAL:           'MEDICAL EMERGENCY',
  DRILL:             'EMERGENCY DRILL',
  ALL_CLEAR:         'ALL CLEAR',
  WELL_KICK:         'WELL KICK IN PROGRESS',
  LOST_CIRCULATION:  'LOST CIRCULATION HAZARD',
  STUCK_PIPE:        'STUCK PIPE / PACKOFF',
  EQUIPMENT_FAILURE: 'EQUIPMENT FAILURE',
};

interface AlertOverlayProps {
  alert: BleAlert;
  onDismiss: () => void;
}

export function AlertOverlay({ alert, onDismiss }: AlertOverlayProps) {
  const cfg = SEVERITY_CONFIG[alert.severity];
  const isCritical = alert.severity === 'CRITICAL';

  return (
    <div className={`alert-overlay ${isCritical ? 'alert-overlay--critical' : ''}`}>
      <div
        className="alert-card"
        style={{
          background: cfg.bg,
          borderColor: cfg.border,
          boxShadow: `0 0 40px ${cfg.glow}55, 0 0 80px ${cfg.glow}22`,
        }}
      >
        {/* Pulsing severity badge */}
        <div className="alert-badge-row">
          <span className="alert-badge" style={{ background: cfg.border, color: '#fff' }}>
            {cfg.icon} {cfg.label}
          </span>
          {isCritical && <span className="alert-blink">● LIVE</span>}
        </div>

        {/* Type heading */}
        <h1 className="alert-type" style={{ color: cfg.border }}>
          {TYPE_LABELS[alert.type]}
        </h1>

        {/* Zone */}
        {alert.zone && (
          <div className="alert-zone">
            <span className="alert-zone-label">Zone</span>
            <span className="alert-zone-value">{alert.zone}</span>
          </div>
        )}

        {/* Message */}
        <p className="alert-message">{alert.message}</p>

        {/* Timestamp */}
        <p className="alert-ts">{alert.timestamp.toLocaleTimeString()}</p>

        {/* Action */}
        <button
          id="alert-dismiss-btn"
          className="alert-dismiss-btn"
          style={{ borderColor: cfg.border, color: cfg.border }}
          onClick={onDismiss}
        >
          {alert.severity === 'INFO' ? '✓ Acknowledged' : 'ACKNOWLEDGE & PROCEED SAFELY'}
        </button>
      </div>
    </div>
  );
}
