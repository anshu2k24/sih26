# eRTMAC-NWIS BLE Safety Gateway Specification
## Hardware Gateway & GATT Server Implementation Guide

---

### 1. Architectural Overview

In the **eRTMAC-NWIS (Real-Time Monitoring & Anomaly Control - Well Integrity System)** ecosystem, worker safety alerts are transmitted across two synchronized channels:
1. **Primary IP Gateway**: Secure WebSocket connection (`/api/ws/wells/{well_id}`) from the central FastAPI server (`server.py`) delivering high-frequency ML anomaly states and supervisory control alerts over local rig WiFi or 4G/5G.
2. **Autonomous Secondary Radio Gateway (BLE)**: Hardware-based Bluetooth Low Energy GATT Server deployed directly on rig floor consoles and zone perimeter beacons (powered by ESP32-WROOM-32 or Nordic nRF52840 SoC). This provides a zero-WiFi, failsafe local radio alarm that triggers worker alarms even during complete rig network outage or cable severance.

---

### 2. GATT Profile & Service Specification

The hardware peripheral implements a custom GATT server compatible with the Web Bluetooth GATT client in `bleService.ts`.

| Parameter | Value |
| :--- | :--- |
| **Device Name** | `NWIS-Rig-Safety-Node` |
| **Service UUID** | `0000ffe0-0000-1000-8000-00805f9b34fb` (16-bit custom base: `FFE0`) |
| **Alert Characteristic UUID** | `0000ffe1-0000-1000-8000-00805f9b34fb` (16-bit custom base: `FFE1`) |
| **Properties** | `READ`, `NOTIFY` |
| **Client Characteristic Config (CCCD)** | `0x2902` (Mandatory for Web Bluetooth notifications) |
| **Negotiated MTU** | 512 bytes (Minimum 23 bytes fallback) |
| **Advertising Mode** | General Discoverable (`ADV_IND`), interval 100ms (160 * 0.625ms) |

---

### 3. Wire Protocol & Packet Formats

The gateway characteristic sends UTF-8 encoded payloads via GATT notifications. The client parser in `bleService.ts` (`parseAlertPayload`) supports two real wire formats:

#### Format A: Delimited Frame (Optimized for Low-Bandwidth BLE Packets)
```
ALERT_ID|TYPE|SEVERITY|ZONE|MESSAGE
```
- **Fields**:
  - `ALERT_ID`: Unique node event identifier (e.g. `ALT-ESP-9842`)
  - `TYPE`: `EVACUATION` | `GAS_LEAK` | `FIRE` | `MEDICAL` | `DRILL` | `ALL_CLEAR`
  - `SEVERITY`: `CRITICAL` | `HIGH` | `MEDIUM` | `LOW` | `INFO`
  - `ZONE`: Rig sub-zone (e.g. `Substructure`, `Drill-Floor`, `Mud-Pits`, `Shale-Shaker`, `Monkey-Board`)
  - `MESSAGE`: Freeform human-readable safety instruction (e.g. `H2S sensor tripped at 15ppm. Evacuate upwind.`)

#### Format B: JSON Frame (Optimized for Rich Machine Telemetry)
```json
{
  "id": "ALT-ESP-10492",
  "type": "EVACUATION",
  "severity": "CRITICAL",
  "zone": "Drill-Floor",
  "message": "Wellhead pressure surge detected. Evacuate drill floor immediately.",
  "timestamp": "2026-09-13T12:30:00.000Z"
}
```
