import type { BleAlert } from '../../services/bleService';
import '../../styles/alerthistory.css';

const SEV_COLOR: Record<BleAlert['severity'], string> = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#3b82f6',
  INFO: '#10b981',
};

const TYPE_SHORT: Record<BleAlert['type'], string> = {
  EVACUATION:        'EVAC',
  GAS_LEAK:          'GAS',
  FIRE:              'FIRE',
  MEDICAL:           'MED',
  DRILL:             'DRILL',
  ALL_CLEAR:         'OK',
  WELL_KICK:         'KICK',
  LOST_CIRCULATION:  'LOSS',
  STUCK_PIPE:        'STUCK',
  EQUIPMENT_FAILURE: 'EQUIP',
};

interface AlertHistoryProps {
  alerts: BleAlert[];
  onClear: () => void;
}

export function AlertHistory({ alerts, onClear }: AlertHistoryProps) {
  if (alerts.length === 0) {
    return (
      <div className="hist-empty">
        <span className="hist-empty-icon">🛡️</span>
        <p>No alerts received yet.</p>
        <p className="hist-empty-sub">All systems nominal.</p>
      </div>
    );
  }

  return (
    <div className="hist-root">
      <div className="hist-header">
        <span className="hist-count">{alerts.length} alert{alerts.length !== 1 ? 's' : ''}</span>
        <button id="hist-clear-btn" className="hist-clear-btn" onClick={onClear}>
          Clear
        </button>
      </div>
      <ul className="hist-list">
        {alerts.map((a) => (
          <li key={a.id} className="hist-item">
            <span
              className="hist-tag"
              style={{ background: SEV_COLOR[a.severity] + '22', color: SEV_COLOR[a.severity], borderColor: SEV_COLOR[a.severity] + '55' }}
            >
              {TYPE_SHORT[a.type]}
            </span>
            <div className="hist-body">
              <p className="hist-msg">{a.message}</p>
              {a.zone && <p className="hist-zone">Zone: {a.zone}</p>}
            </div>
            <span className="hist-ts">
              {new Date(a.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
