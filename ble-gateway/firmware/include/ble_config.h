/**
 * eRTMAC-NWIS Worker Safety BLE Gateway
 * BLE Configuration & UUID Definitions
 *
 * Configured Service & Characteristic UUIDs matching the Worker Safety PWA
 */

#ifndef BLE_CONFIG_H
#define BLE_CONFIG_H

#include <Arduino.h>

// Device Identity
#define BLE_DEVICE_NAME             "eRTMAC-Rig-Gateway"
#define BLE_MANUFACTURER_DATA       "eRTMAC-NWIS"

// Primary 128-bit UUIDs (matching VITE_BLE_SERVICE_UUID / VITE_BLE_ALERT_CHARACTERISTIC_UUID)
#define DEFAULT_SERVICE_UUID        "0000ffe0-0000-1000-8000-00805f9b34fb"
#define DEFAULT_ALERT_CHAR_UUID     "0000ffe1-0000-1000-8000-00805f9b34fb"

// Protocol Constraints
#define MAX_PAYLOAD_SIZE            512     // Maximum alert packet bytes (bounded MTU)
#define SERIAL_BAUD_RATE            115200  // Serial bridge communication speed
#define HEARTBEAT_INTERVAL_MS       15000   // Status LED and serial heartbeat interval

// Hardware Pins (Adjust per board target)
#if defined(CONFIG_IDF_TARGET_ESP32S3)
    #define STATUS_LED_PIN          38      // Built-in RGB LED or status pin on S3
#else
    #define STATUS_LED_PIN          2       // Standard ESP32 onboard LED (GPIO 2)
#endif

#endif // BLE_CONFIG_H
