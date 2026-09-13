# eRTMAC-NWIS Physical BLE Bench Testing Guide

## 1. Bench Test Equipment
- 1x ESP32-S3 or ESP32-WROOM-32 board
- 1x USB-C / Micro-USB cable
- 1x Android phone running Google Chrome (v100+)
- Host PC running the eRTMAC-NWIS backend and Worker Safety PWA over HTTPS (or localhost port forward)

---

## 2. Step-by-Step Bench Validation

### Step 1: Power On & Firmware Verification
1. Plug the ESP32 into the PC.
2. Open Serial Monitor at 115200 baud.
3. Verify the boot banner:
   ```text
   ==================================================
    eRTMAC-NWIS Physical BLE Safety Gateway v2.0.0
   ==================================================
   [BLE] Gateway Advertising as 'eRTMAC-Rig-Gateway'
   [BLE] Service UUID:        0000ffe0-0000-1000-8000-00805f9b34fb
   [BLE] Characteristic UUID: 0000ffe1-0000-1000-8000-00805f9b34fb
   ```

### Step 2: Android Phone Web Bluetooth Connection
1. Open the Worker Safety PWA in Google Chrome on the Android phone.
2. Tap `● BLE: NOT CONNECTED` in the top header.
3. Tap **[ Connect Physical Safety Beacon ]**.
4. In Chrome's native Bluetooth device picker, select **`eRTMAC-Rig-Gateway`**.
5. Observe the Serial Monitor:
   ```text
   [BLE] Worker phone connected! Active clients: 1
   ```
6. In the PWA header, observe state transition:
   `BLE: CONNECTING…` → **`BLE: CONNECTED`** (solid green dot).

### Step 3: Trigger an Authoritative Test Alert
Send the following JSON frame into the serial terminal:
```json
{"alert_id":"ALT-HW-001","type":"GAS_LEAK","severity":"CRITICAL","zone":"SUBSTRUCTURE","message":"H2S gas sensor tripped at 18ppm. Evacuate.","timestamp":1790000000,"sequence":1}
```

### Step 4: Validate PWA Reception & Alarm
1. The Android phone receives the BLE GATT notification in real time.
2. Full-screen red alert overlay appears immediately:
   - Icon & Title: `🚨 CRITICAL ANOMALY — GAS LEAK Alert`
   - Incident ID: `ALT-HW-001`
   - Description: `H2S gas sensor tripped at 18ppm. Evacuate.`
3. Synthesized Web Audio dual-tone siren plays.
4. Device haptic motor rumbles in critical duty cycle `[400ms, 100ms, 400ms, 100ms, 800ms]`.

### Step 5: Acknowledge and Verify Persistence
1. Tap **`ACKNOWLEDGE & PROCEED SAFELY`**.
2. Alert overlay dismisses.
3. Alert appears in the `Alerts` tab history marked:
   - `✅ Server Confirmed` (if network connected) or `⚠️ Local Ack Only` (if offline).
