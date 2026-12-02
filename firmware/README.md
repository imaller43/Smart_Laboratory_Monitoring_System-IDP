# Firmware (`ESP32-S3-N16R8` Main Node & `Seeed Studio XIAO ESP32C3` LoRa Gateway)

**Owners:** Hardware & Embedded Engineer + Control Logic Developer

## Directory Structure
```text
firmware/
├── main_node/                          # ESP32-S3-N16R8 Main Node Firmware & 3-Tab LittleFS GUI
│   ├── main_node.ino                   # Dual-Core FreeRTOS Safety State Machine + WSS Fleet MQTT + LoRa
│   ├── pins.h                          # Centralized GPIO Pinout & Active-LOW/HIGH Polarity Macros
│   ├── partitions.csv                  # Custom 16MB Flash Partition Table (Dual 4MB OTA + 2MB LittleFS)
│   └── data/                           # LittleFS Web GUI Files (Upload via Ctrl+Shift+P -> Upload LittleFS)
│       ├── login.html                  # Cookie-session login page
│       ├── index.html                  # Dashboard (Wi-Fi | Auth, full-width ESP32 Health, Live Sensors & Actuators)
│       ├── iot.html                    # Unified IoT & Alerts (MQTT + Node-RED Telegram status, Device Name, Alert Every, Fleet Commands)
│       ├── update.html                 # System Update (Check for Update button + Firmware/LittleFS .bin upload)
│       ├── style.css                   # Light/Dark responsive stylesheet
│       ├── app.js                      # Theme toggle & shared utilities
│       ├── config.example.json         # Tracked default configuration template (esp32_fleet placeholder)
│       ├── users.json                  # Default login credentials (admin / admin123)
│       └── fs_version.txt              # LittleFS image version
├── gateway_node/                       # Seeed Studio XIAO ESP32C3 433MHz LoRa Fallback Gateway & 3-Tab LittleFS GUI
│   ├── gateway_node.ino                # LoRa RX (SCK=D2/4, MISO=D3/5, MOSI=D4/6, CS=D5/7, RST=D1/3, DIO0=D10/10) -> WSS Fleet MQTT/OTA
│   ├── pins.h                          # XIAO ESP32C3 Strapping-Safe LoRa SPI Pinout (from docs/BluePrint.md Section 10)
│   └── data/                           # 3-Tab LittleFS Web GUI Files (Upload via Ctrl+Shift+P -> Upload LittleFS)
├── tests/
│   └── polarity_and_hardware_test/     # Bench diagnostic sketch for I2C scan + Flame/Relay polarity check
└── .gitignore
```

## Fleet MQTT & Centralized Telegram Hub (Option 2 Credentials)
* Both boards connect directly to the public Azure WSS MQTT endpoint **`wss://lab-mqtt.ikmaliman.my:443/mqtt`** using the shared least-privilege **`esp32_fleet`** account.
* All Telegram messaging, hazard alerts, boot-up LAN IP notices, LWT offline warnings, and interactive commands (`/nodes`, `/status`, `/sensors`, `/health`, `/ota`, `/help`) are handled centrally by **Node-RED** — do **not** install `UniversalTelegramBot` on ESP32.
* **First-Time LittleFS Provisioning:** Copy `config.example.json` to git-ignored `data/config.json` on each node and paste your `MQTT_ESP32_FLEET_PASS` into `"mqttPass"` before running **`Upload LittleFS`**. All subsequent LittleFS OTA updates preserve `config.json` automatically via `backupConfigs()` / `restoreConfigs()`.

## Quick Start in Arduino IDE 2.3.11

### 1. Main Node (`ESP32-S3-N16R8`) — [`main_node/main_node.ino`](./main_node/main_node.ino)
- **Board:** `ESP32S3 Dev Module`
- **Flash Size:** `16MB (128Mb)` (`QIO 80MHz`)
- **PSRAM:** `OPI PSRAM`
- **Partition Scheme:** `Custom` (uses `main_node/partitions.csv`)
- **Fallback AP:** `LabSafety-S3-Setup` (password: `12345678`, IP: `http://192.168.4.1`, login: `admin` / `admin123`)

### 2. Gateway Node (`Seeed Studio XIAO ESP32C3`) — [`gateway_node/gateway_node.ino`](./gateway_node/gateway_node.ino)
- **External Antenna:** Snap the included 2.4 GHz U.FL FPC antenna onto the U.FL connector before powering on.
- **Board:** `XIAO_ESP32C3` (under `esp32` by Espressif Systems v3.x)
- **USB CDC On Boot:** `Enabled`
- **Flash Size:** `4MB (32Mb)`
- **Partition Scheme:** `Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)`
- **Fallback AP:** `LabSafety-GW-Setup` (password: `12345678`, IP: `http://192.168.4.1`, login: `admin` / `admin123`)
