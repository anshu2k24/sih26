/**
 * eRTMAC-NWIS Physical BLE Gateway Firmware
 * Target: ESP32-S3 / Standard ESP32
 *
 * Exposes a physical BLE GATT Server broadcasting authoritative drilling hazard
 * alerts from the eRTMAC-NWIS FastAPI backend to Android worker handsets.
 *
 * Wire Protocol: Authoritative JSON or 5-part delimited frames bounded to 512 bytes.
 */

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include "ble_config.h"

// State tracking
static BLEServer* pServer = nullptr;
static BLECharacteristic* pAlertCharacteristic = nullptr;
static uint32_t connectedClients = 0;
static uint32_t totalAlertsDispatched = 0;
static uint32_t messageSequence = 0;
static unsigned long lastHeartbeat = 0;

// Incoming serial buffer for gateway commands
static char serialBuffer[MAX_PAYLOAD_SIZE + 1];
static size_t bufferIndex = 0;

/**
 * BLE Server Callbacks: Tracks physical client connections and maintains advertising
 */
class GatewayServerCallbacks : public BLEServerCallbacks {
    void onConnect(BLEServer* pServer, esp_ble_gatts_cb_param_t* param) override {
        connectedClients++;
        Serial.printf("[BLE] Worker phone connected! Active clients: %u\n", connectedClients);
        // Continue advertising so multiple worker handsets can subscribe to safety alerts
        BLEDevice::startAdvertising();
    }

    void onDisconnect(BLEServer* pServer) override {
        if (connectedClients > 0) {
            connectedClients--;
        }
        Serial.printf("[BLE] Worker phone disconnected. Active clients: %u\n", connectedClients);
        // Re-start advertising immediately so disconnected phones can reconnect
        BLEDevice::startAdvertising();
    }
};

/**
 * Validates whether an incoming payload adheres to the eRTMAC-NWIS alert wire protocol.
 * Must be valid JSON containing "alert_id" or 5-part delimited frame.
 */
static bool validateAlertPayload(const char* payload, size_t length) {
    if (length == 0 || length > MAX_PAYLOAD_SIZE) {
        Serial.printf("[ERR] Rejected: Invalid payload length (%zu bytes, max %d)\n", length, MAX_PAYLOAD_SIZE);
        return false;
    }

    // Check for JSON frame
    if (payload[0] == '{' && payload[length - 1] == '}') {
        // Enforce authoritative alert_id requirement
        if (strstr(payload, "\"alert_id\"") == nullptr && strstr(payload, "\"id\"") == nullptr) {
            Serial.println("[ERR] Rejected: JSON frame missing authoritative 'alert_id' field.");
            return false;
        }
        return true;
    }

    // Check for 5-part delimited frame: ALERT_ID|TYPE|SEVERITY|ZONE|MESSAGE
    int pipeCount = 0;
    for (size_t i = 0; i < length; i++) {
        if (payload[i] == '|') pipeCount++;
    }

    if (pipeCount >= 4) {
        return true; // Authoritative 5-part frame
    }

    Serial.println("[ERR] Rejected: Payload is neither valid JSON nor authoritative delimited frame.");
    return false;
}

/**
 * Dispatches an alert payload to all connected worker handsets via BLE GATT notifications.
 */
static bool broadcastAlert(const char* payload, size_t length) {
    if (!pAlertCharacteristic) {
        Serial.println("[ERR] Alert characteristic uninitialized.");
        return false;
    }

    if (!validateAlertPayload(payload, length)) {
        return false;
    }

    // Update the characteristic value
    pAlertCharacteristic->setValue((uint8_t*)payload, length);

    // Notify connected BLE clients
    if (connectedClients > 0) {
        pAlertCharacteristic->notify();
        totalAlertsDispatched++;
        messageSequence++;
        Serial.printf("[BLE] >>> Alert #%u notified to %u client(s) (%zu bytes)\n",
                      messageSequence, connectedClients, length);
        Serial.printf("[BLE] Payload: %s\n", payload);
        return true;
    } else {
        Serial.printf("[BLE] Alert cached in characteristic. (0 active phone connections, stored for read)\n");
        return true;
    }
}

void setup() {
    Serial.begin(SERIAL_BAUD_RATE);
    delay(1500);

    Serial.println("==================================================");
    Serial.printf(" eRTMAC-NWIS Physical BLE Safety Gateway v%s\n", BLE_GATEWAY_VERSION);
    Serial.println("==================================================");

    // Initialize BLE Subsystem
    BLEDevice::init(BLE_DEVICE_NAME);
    BLEDevice::setMTU(MAX_PAYLOAD_SIZE);

    // Create BLE GATT Server
    pServer = BLEDevice::createServer();
    pServer->setCallbacks(new GatewayServerCallbacks());

    // Create Safety Alert Service
    BLEService* pService = pServer->createService(DEFAULT_SERVICE_UUID);

    // Create Alert Characteristic (READ + NOTIFY)
    pAlertCharacteristic = pService->createCharacteristic(
        DEFAULT_ALERT_CHAR_UUID,
        BLECharacteristic::PROPERTY_READ |
        BLECharacteristic::PROPERTY_NOTIFY
    );

    // Add standard Client Characteristic Configuration Descriptor (0x2902)
    pAlertCharacteristic->addDescriptor(new BLE2902());

    // Initial default state
    const char* initialMsg = "{\"status\":\"STANDBY\",\"message\":\"Gateway ready. Waiting for rig alerts.\"}";
    pAlertCharacteristic->setValue((uint8_t*)initialMsg, strlen(initialMsg));

    // Start Service
    pService->start();

    // Configure Advertising
    BLEAdvertising* pAdvertising = BLEDevice::getAdvertising();
    pAdvertising->addServiceUUID(DEFAULT_SERVICE_UUID);
    pAdvertising->setScanResponse(true);
    pAdvertising->setMinPreferred(0x06); // Functions well with Android
    pAdvertising->setMinPreferred(0x12);

    BLEDevice::startAdvertising();

    Serial.printf("[BLE] Gateway Advertising as '%s'\n", BLE_DEVICE_NAME);
    Serial.printf("[BLE] Service UUID:        %s\n", DEFAULT_SERVICE_UUID);
    Serial.printf("[BLE] Characteristic UUID: %s\n", DEFAULT_ALERT_CHAR_UUID);
    Serial.printf("[BLE] MAC Address:         %s\n", BLEDevice::getAddress().toString().c_str());
    Serial.println("[GATEWAY] Ready to receive backend alert JSON over Serial interface.");
}

void loop() {
    // 1. Process incoming alerts from Serial bridge (FastAPI backend or test agent)
    while (Serial.available() > 0) {
        char c = Serial.read();

        if (c == '\r') continue; // Ignore carriage return

        if (c == '\n') {
            if (bufferIndex > 0) {
                serialBuffer[bufferIndex] = '\0';
                broadcastAlert(serialBuffer, bufferIndex);
                bufferIndex = 0;
            }
        } else {
            if (bufferIndex < MAX_PAYLOAD_SIZE) {
                serialBuffer[bufferIndex++] = c;
            } else {
                // Overflow detected: discard and reset
                Serial.println("[ERR] Serial input buffer overflow (> 512 bytes). Packet discarded.");
                bufferIndex = 0;
            }
        }
    }

    // 2. Periodic status heartbeat
    unsigned long now = millis();
    if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        lastHeartbeat = now;
        Serial.printf("[HEARTBEAT] Up: %lus | Clients: %u | Dispatched Alerts: %u\n",
                      now / 1000, connectedClients, totalAlertsDispatched);
    }
}
