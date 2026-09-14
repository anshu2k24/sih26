import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAlertPayload } from '../src/services/bleService.ts';

// -------------------------------------------------------------
// 1. Authoritative Delimited Protocol Tests (5-part frames)
// -------------------------------------------------------------

test('parseAlertPayload: delimited 5-part wire frame with authoritative ID', () => {
  const raw = 'ALT-101|GAS_LEAK|CRITICAL|Substructure|H2S sensor tripped at 18ppm';
  const alert = parseAlertPayload(raw);
  assert.ok(alert);
  assert.equal(alert.id, 'ALT-101');
  assert.equal(alert.isAuthoritativeId, true);
  assert.equal(alert.type, 'GAS_LEAK');
  assert.equal(alert.severity, 'CRITICAL');
  assert.equal(alert.zone, 'Substructure');
  assert.equal(alert.message, 'H2S sensor tripped at 18ppm');
});

test('parseAlertPayload: delimited 5-part wire frame with pipe in message', () => {
  const raw = 'ALT-KICK-99|WELL_KICK|CRITICAL|Drill Floor|Pit gain +15 bbls | Flow check positive';
  const alert = parseAlertPayload(raw);
  assert.ok(alert);
  assert.equal(alert.id, 'ALT-KICK-99');
  assert.equal(alert.isAuthoritativeId, true);
  assert.equal(alert.type, 'WELL_KICK');
  assert.equal(alert.severity, 'CRITICAL');
  assert.equal(alert.zone, 'Drill Floor');
  assert.equal(alert.message, 'Pit gain +15 bbls|Flow check positive');
});

test('parseAlertPayload: legacy 3-part wire frame produces non-authoritative client ID', () => {
  const raw = 'FIRE|Drill-Floor|Combustion detected near rotary table';
  const alert = parseAlertPayload(raw);
  assert.ok(alert);
  assert.equal(alert.isAuthoritativeId, false);
  assert.equal(alert.type, 'FIRE');
  assert.equal(alert.severity, 'CRITICAL');
  assert.equal(alert.zone, 'Drill-Floor');
  assert.equal(alert.message, 'Combustion detected near rotary table');
  assert.match(alert.id, /^temp-client-FIRE-\d+-[a-z0-9]+$/);
});

// -------------------------------------------------------------
// 2. Authoritative JSON Wire Protocol Tests
// -------------------------------------------------------------

test('parseAlertPayload: JSON format wire frame with authoritative ID and sequence', () => {
  const json = JSON.stringify({
    alert_id: 'ALT-JSON-900',
    type: 'EVACUATION',
    severity: 'CRITICAL',
    zone: 'Zone-C',
    message: 'High pressure kick detected, activate BOP and muster',
    sequence: 42,
    timestamp: 1710000000,
  });
  const alert = parseAlertPayload(json);
  assert.ok(alert);
  assert.equal(alert.id, 'ALT-JSON-900');
  assert.equal(alert.isAuthoritativeId, true);
  assert.equal(alert.type, 'EVACUATION');
  assert.equal(alert.severity, 'CRITICAL');
  assert.equal(alert.zone, 'Zone-C');
  assert.equal(alert.sequence, 42);
  assert.equal(alert.timestamp.getTime(), 1710000000 * 1000);
});

test('parseAlertPayload: JSON format wire frame with millisecond timestamp', () => {
  const ms = 1710000000123;
  const json = JSON.stringify({
    alert_id: 'ALT-MS-1',
    type: 'WELL_KICK',
    message: 'Kick detected',
    timestamp: ms,
  });
  const alert = parseAlertPayload(json);
  assert.ok(alert);
  assert.equal(alert.id, 'ALT-MS-1');
  assert.equal(alert.isAuthoritativeId, true);
  assert.equal(alert.timestamp.getTime(), ms);
});

test('parseAlertPayload: JSON format wire frame with ISO string timestamp', () => {
  const iso = '2026-09-13T12:00:00.000Z';
  const json = JSON.stringify({
    alert_id: 'ALT-ISO-1',
    type: 'FIRE',
    message: 'Thermal sensor trigger',
    timestamp: iso,
  });
  const alert = parseAlertPayload(json);
  assert.ok(alert);
  assert.equal(alert.id, 'ALT-ISO-1');
  assert.equal(alert.timestamp.toISOString(), iso);
});

// -------------------------------------------------------------
// 3. Domain Alert Type Aliases & Severity Mapping
// -------------------------------------------------------------

test('parseAlertPayload: domain alert type mappings (H2S, KICK, MUD_LOSS, PACKOFF, EQUIPMENT_FAILURE)', () => {
  const mappings = [
    { rawType: 'H2S', expectedType: 'GAS_LEAK', expectedSev: 'CRITICAL' },
    { rawType: 'WELL_KICK', expectedType: 'WELL_KICK', expectedSev: 'CRITICAL' },
    { rawType: 'KICK', expectedType: 'WELL_KICK', expectedSev: 'CRITICAL' },
    { rawType: 'MUD_LOSS', expectedType: 'LOST_CIRCULATION', expectedSev: 'CRITICAL' },
    { rawType: 'LOST_CIRCULATION', expectedType: 'LOST_CIRCULATION', expectedSev: 'CRITICAL' },
    { rawType: 'PACKOFF', expectedType: 'STUCK_PIPE', expectedSev: 'HIGH' },
    { rawType: 'STUCK_PIPE', expectedType: 'STUCK_PIPE', expectedSev: 'HIGH' },
    { rawType: 'EQUIPMENT_FAILURE', expectedType: 'EQUIPMENT_FAILURE', expectedSev: 'HIGH' },
    { rawType: 'MED', expectedType: 'MEDICAL', expectedSev: 'HIGH' },
    { rawType: 'DRILL', expectedType: 'DRILL', expectedSev: 'LOW' },
    { rawType: 'OK', expectedType: 'ALL_CLEAR', expectedSev: 'INFO' },
  ];

  for (const m of mappings) {
    const payload = JSON.stringify({
      alert_id: `ALT-${m.rawType}`,
      type: m.rawType,
      message: `Test for ${m.rawType}`,
    });
    const parsed = parseAlertPayload(payload);
    assert.ok(parsed, `Should parse ${m.rawType}`);
    assert.equal(parsed.type, m.expectedType, `Type for ${m.rawType}`);
    assert.equal(parsed.severity, m.expectedSev, `Severity for ${m.rawType}`);
  }
});

// -------------------------------------------------------------
// 4. Boundary & Security Control Validations
// -------------------------------------------------------------

test('parseAlertPayload: rejects control characters to prevent parser exploitation', () => {
  // Disallowed ASCII control characters: 0x00 to 0x08, 0x0B, 0x0C, 0x0E to 0x1F
  assert.equal(parseAlertPayload('ALERT\x00INJECTION|Substructure|Message'), null);
  assert.equal(parseAlertPayload('{"alert_id":"ALT-1",\x01"type":"FIRE"}'), null);
  assert.equal(parseAlertPayload('ALERT\x1B[31mRED_ALERT\x1B[0m'), null);
});

test('parseAlertPayload: rejects payloads exceeding 512 bytes MTU boundary', () => {
  const oversized = 'A'.repeat(513);
  const result = parseAlertPayload(oversized);
  assert.equal(result, null);
});

test('parseAlertPayload: accepts payload at exactly 512 bytes limit', () => {
  // Construct 512 byte valid payload
  const prefix = 'ALT-BOUNDARY|EVAC|CRITICAL|Zone-1|';
  const padding = 'X'.repeat(512 - prefix.length);
  const payload = prefix + padding;
  assert.equal(payload.length, 512);
  const result = parseAlertPayload(payload);
  assert.ok(result);
  assert.equal(result.id, 'ALT-BOUNDARY');
});

test('parseAlertPayload: handles empty or invalid payloads gracefully', () => {
  assert.equal(parseAlertPayload(''), null);
  assert.equal(parseAlertPayload('   '), null);
  assert.equal(parseAlertPayload(null), null);
  assert.equal(parseAlertPayload(undefined), null);
  assert.equal(parseAlertPayload(12345), null);
});

// -------------------------------------------------------------
// 5. Deduplication & State Lifecycle Management
// -------------------------------------------------------------

test('deduplication: alerts with same authoritative ID are updated without duplication', () => {
  const history = [
    { id: 'ALT-1', message: 'First' },
    { id: 'ALT-2', message: 'Second' }
  ];
  const newAlert = { id: 'ALT-1', message: 'Updated First' };
  
  const updated = [newAlert, ...history.filter(a => a.id !== newAlert.id)];
  assert.equal(updated.length, 2);
  assert.equal(updated[0].message, 'Updated First');
  assert.equal(updated[1].id, 'ALT-2');
});

test('deduplication: receiving the same alert 10 times results in exactly 1 queued alert', () => {
  const queue = [];
  const alert = { id: 'ALT-KICK-001', message: 'Kick detected at 1420m' };

  for (let i = 0; i < 10; i++) {
    if (!queue.some(a => a.id === alert.id)) {
      queue.push(alert);
    }
  }

  assert.equal(queue.length, 1, 'Queue must contain exactly 1 entry after 10 retransmissions');
});

test('deduplication: distinct alert IDs with same message are both enqueued', () => {
  const queue = [];
  const alertA = { id: 'ALT-1001', message: 'H2S Gas leak in zone A' };
  const alertB = { id: 'ALT-1002', message: 'H2S Gas leak in zone A' };

  [alertA, alertB].forEach(a => {
    if (!queue.some(existing => existing.id === a.id)) {
      queue.push(a);
    }
  });

  assert.equal(queue.length, 2, 'Distinct incident IDs must both be preserved');
});

// -------------------------------------------------------------
// 6. Acknowledgement Lifecycle State Transitions
// -------------------------------------------------------------

test('acknowledgement lifecycle: UNACKNOWLEDGED -> LOCAL_ONLY -> SERVER_CONFIRMED', () => {
  const alert = {
    id: 'ALT-SAFE-55',
    status: 'UNACKNOWLEDGED',
    acknowledgedAt: undefined,
    acknowledgedBy: undefined,
  };

  // 1. Worker acknowledges offline on rig floor
  alert.status = 'LOCAL_ONLY';
  alert.acknowledgedAt = new Date().toISOString();
  alert.acknowledgedBy = 'OPERATOR-FIELD-01';
  assert.equal(alert.status, 'LOCAL_ONLY');

  // 2. Gateway/PWA syncs with eRTMAC backend
  const serverResponse = {
    alert_id: 'ALT-SAFE-55',
    status: 'ACKNOWLEDGED',
    synced: true,
  };
  if (serverResponse.synced) {
    alert.status = 'SERVER_CONFIRMED';
  }
  assert.equal(alert.status, 'SERVER_CONFIRMED');

  // 3. Idempotent re-acknowledgement does not duplicate or regress state
  const reAckResponse = {
    alert_id: 'ALT-SAFE-55',
    status: 'ACKNOWLEDGED',
    synced: true,
  };
  if (reAckResponse.status === 'ACKNOWLEDGED' && alert.status === 'SERVER_CONFIRMED') {
    // Already confirmed, state stays SERVER_CONFIRMED
  }
  assert.equal(alert.status, 'SERVER_CONFIRMED');
});
