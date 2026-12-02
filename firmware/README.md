# Firmware (`ESP32-S3-N16R8` Main Node & `Seeed Studio XIAO ESP32C3` LoRa Gateway)

**Owners:** Hardware & Embedded Engineer + Control Logic Developer  
**Toolchain:** Arduino IDE `2.3.11` | Board Package: `esp32` by Espressif Systems (`v3.x`) | Plugin: `arduino-littlefs-upload`

---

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

---

## Fleet MQTT & Centralized Telegram Hub (Option 2 Credentials)
* Both boards connect directly to the public Azure WSS MQTT endpoint **`wss://lab-mqtt.ikmaliman.my:443/mqtt`** using the shared least-privilege **`esp32_fleet`** account.
* All Telegram messaging, hazard alerts, boot-up LAN IP notices, LWT offline warnings, and interactive commands (`/nodes`, `/status`, `/sensors`, `/health`, `/ota`, `/help`) are handled centrally by **Node-RED** — do **not** install `UniversalTelegramBot` on ESP32.
* **First-Time LittleFS Provisioning:** Copy `config.example.json` to git-ignored `data/config.json` on each node and paste your `MQTT_ESP32_FLEET_PASS` into `"mqttPass"` before running **`Upload LittleFS`**. All subsequent LittleFS OTA updates preserve `config.json` automatically via `backupConfigs()` / `restoreConfigs()`.

---

## Arduino IDE 2.3.11 Prerequisites & Required Libraries

* **Additional Boards Manager URL:** `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
* **Boards Manager Package:** `esp32` by Espressif Systems (`v3.x`)
* **Filesystem Uploader Plugin:** `arduino-littlefs-upload` (press `Ctrl + Shift + P` → **`Upload LittleFS to Pico/ESP8266/ESP32`**)
* **Libraries (Library Manager):**
  * **Both Nodes:** `LoRa` *(Sandeep Mistry)*, `ArduinoJson` *(v7.x, Benoit Blanchon)*, `PubSubClient` *(Nick O'Leary)*, `WebSockets` *(Markus Sattler / Links2004)*
  * **Main Node Only:** `Adafruit BME280 Library`, `Adafruit SGP30 Sensor`, `U8g2`, `MyLD2410`, `Adafruit NeoPixel`

---

## Full Arduino IDE `Tools` Configuration

### 1. Main Node (`ESP32-S3-N16R8`) — [`main_node/main_node.ino`](./main_node/main_node.ino)

**CLI / GitHub Actions FQBN:** `esp32:esp32:esp32s3:CDCOnBoot=cdc,FlashMode=qio,FlashSize=16M,PSRAM=opi,PartitionScheme=custom`

| Tools Menu Item | Setting | Notes |
| :--- | :--- | :--- |
| **Board** | `ESP32S3 Dev Module` | Under `esp32` by Espressif Systems (`v3.x`) |
| **USB CDC On Boot** | `Enabled` | Matches CI FQBN (`CDCOnBoot=cdc`) for native USB-C port |
| **CPU Frequency** | `240MHz (WiFi)` | Default dual-core clock speed |
| **Core Debug Level** | `None` | Firmware uses OTA with zero `Serial.print` |
| **USB DFU On Boot** | `Disabled` | Default |
| **Erase All Flash Before Sketch Upload** | `Disabled` | Set `Enabled` only for a full clean factory wipe |
| **Events Run On** | `Core 1` | Default |
| **Flash Mode** | `QIO 80MHz` | Required for `ESP32-S3-N16R8` quad flash (`FlashMode=qio`) |
| **Flash Size** | `16MB (128Mb)` | Matches `N16` 16 MB Flash (`FlashSize=16M`) |
| **JTAG Adapter** | `Disabled` | Default |
| **Arduino Runs On** | `Core 1` | Default |
| **USB Firmware MSC On Boot** | `Disabled` | Default |
| **Partition Scheme** | `Custom` | **Required** — automatically loads `main_node/partitions.csv` (Dual 4 MB OTA + 2 MB LittleFS) |
| **PSRAM** | `OPI PSRAM` | **Required** — matches `R8` 8 MB Octal PSRAM (`PSRAM=opi`) |
| **Upload Mode** | `UART0 / Hardware CDC` | Default for USB-C flashing |
| **Upload Speed** | `921600` | Lower to `460800` or `115200` if upload drops |
| **USB Mode** | `Hardware CDC and JTAG` | Default |
| **Zigbee Mode** | `Disabled` | Default *(if shown in Core 3.x)* |
| **Port** | `COMx` *(USB)* or `lab_main_s3 at <IP>` *(OTA)* | Use USB port for initial flash & `Upload LittleFS` |

* **Fallback AP:** `LabSafety-S3-Setup` | **Password:** `12345678` | **Portal:** `http://192.168.4.1` | **Default Login:** `admin` / `admin123`

---

### 2. Gateway Node (`Seeed Studio XIAO ESP32C3`) — [`gateway_node/gateway_node.ino`](./gateway_node/gateway_node.ino)

> **Hardware Requirement:** Snap the included **2.4 GHz U.FL FPC external antenna** onto the U.FL connector **before** powering on the board (the XIAO ESP32C3 has no onboard ceramic Wi-Fi antenna).

**CLI / GitHub Actions FQBN:** `esp32:esp32:XIAO_ESP32C3:PartitionScheme=min_spiffs`

| Tools Menu Item | Setting | Notes |
| :--- | :--- | :--- |
| **Board** | `XIAO_ESP32C3` | Under `esp32` by Espressif Systems (`v3.x`) |
| **CPU Frequency** | `160MHz (WiFi)` | Default full speed for single-core RISC-V |
| **Core Debug Level** | `None` | Firmware uses OTA with zero `Serial.print` |
| **Erase All Flash Before Sketch Upload** | `Disabled` | Set `Enabled` only for a full clean factory wipe |
| **Flash Frequency** | `80MHz` | Default |
| **Flash Mode** | `QIO` | Default on `XIAO_ESP32C3` *(use `DIO` only if boot-looping)* |
| **Flash Size** | `4MB (32Mb)` | Fixed 4 MB flash on XIAO ESP32C3 *(built-in if menu item is hidden)* |
| **Partition Scheme** | `Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)` | **Required** (`PartitionScheme=min_spiffs`) — fits WSS TLS + WebServer + LoRa in dual OTA slots with 128 KB (`0x20000`) LittleFS |
| **Upload Speed** | `921600` | Lower to `460800` or `115200` if upload drops |
| **USB CDC On Boot** | `Enabled` | Built-in default on `XIAO_ESP32C3` *(active automatically if hidden)* |
| **Port** | `COMx` *(USB)* or `lab_gateway_xiao at <IP>` *(OTA)* | If COM port is missing: hold **B (BOOT)** → tap **R (RESET)** → release **B** |

* **Fallback AP:** `LabSafety-GW-Setup` | **Password:** `12345678` | **Portal:** `http://192.168.4.1` | **Default Login:** `admin` / `admin123`
