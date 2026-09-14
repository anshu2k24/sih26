# eRTMAC-NWIS BLE Wire Protocol & GATT Characteristics

## 1. GATT Table Architecture

```
eRTMAC-Rig-Gateway (Peripheral)
 └── Primary Service: 0000ffe0-0000-1000-8000-00805f9b34fb
      └── Characteristic: 0000ffe1-0000-1000-8000-00805f9b34fb
           ├── Properties: READ, NOTIFY
           ├── Value: UTF-8 String (JSON Alert Packet, max 512 bytes)
           └── Descriptors:
                └── Client Characteristic Configuration (0x2902)
```

---

## 2. Packet Specifications

### Primary Authoritative JSON Frame
```json
{
  "alert_id": "ALT-10042",
  "type": "GAS_LEAK",
  "severity": "CRITICAL",
  "zone": "SUBSTRUCTURE",
  "message": "H2S detector tripped at 18ppm",
  "timestamp": 1790001200,
  "sequence": 42
}
```

### Constraints & Edge Cases
1. **Size Limit**: 512 bytes max. If an alert exceeds 512 bytes, the firmware discards the serial packet and emits an error log to prevent BLE buffer truncation.
2. **Authoritative ID**: Must have `"alert_id"` or `"id"`. If missing, the firmware rejects the packet as non-authoritative.
3. **Multiple Clients**: The ESP32 GATT server maintains a client count and automatically re-initiates advertising whenever clients disconnect, allowing multiple handsets on the rig floor to stay connected.
