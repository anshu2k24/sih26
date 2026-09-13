# eRTMAC-NWIS BLE Gateway — Hardware Setup & Flashing Runbook

## 1. Supported Hardware Platforms

| Platform | Microcontroller | BLE Version | USB Interface | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **ESP32-S3-DevKitC-1** *(Preferred)* | ESP32-S3 (Dual Xtensa LX7) | Bluetooth 5.0 LE | Native USB CDC | High throughput, reliable 512B MTU |
| **ESP32-WROOM-32** *(Standard)* | ESP32-D0WDQ6 | Bluetooth 4.2 / 5.0 | CP2102 / CH340 | Ubiquitous, low cost |
| **Nordic nRF52840-DK** | Cortex-M4F | Bluetooth 5.0 / Long Range | J-Link OB | High RF sensitivity |

---

## 2. Flashing the Firmware via PlatformIO

### Prerequisites:
- VS Code with **PlatformIO IDE** extension, or CLI `pio`.
- USB data cable connected to the ESP32 board.

### Build and Flash Commands:

```bash
cd ble-gateway/firmware

# For ESP32-S3 (Preferred):
pio run -e esp32-s3-devkitc-1 -t upload

# For Standard ESP32 (WROOM-32):
pio run -e esp32-devkit-v1 -t upload

# Open Serial Monitor:
pio device monitor -b 115200
```

---

## 3. Serial Gateway Interface (Backend to ESP32 Bridge)

When connected to the rig computer running the FastAPI orchestration backend:
1. Connect ESP32 via USB. It enumerates as a serial device (e.g., `COM3` on Windows, `/dev/ttyUSB0` on Linux).
2. The FastAPI backend or Python bridge script writes alert JSON frames terminated by a newline (`\n`).
3. The ESP32 parses the line, validates the `alert_id`, and immediately fires a BLE GATT notification.

### Manual Test via Serial:
Send this line into the serial monitor at 115200 baud:
```json
{"alert_id":"ALT-BENCH-001","type":"WELL_KICK","severity":"CRITICAL","zone":"RIG_FLOOR","message":"SPP dropped 22 bar. Possible kick.","timestamp":1790000000,"sequence":1}
```

The ESP32 responds:
```text
[BLE] >>> Alert #1 notified to 1 client(s) (153 bytes)
```
