# IDP Firmware Architecture: Lab Safety Monitoring System
**Hardware:** ESP32-S3-N16R8 (Main Node) & Seeed Studio XIAO ESP32C3 (Gateway)
**OS:** FreeRTOS (Dual-Core on Main Node, Single-Core RISC-V on Gateway)
**Toolchain:** Arduino IDE 2.3.11 (`esp32` by Espressif Systems v3.x, `16MB Flash`, `OPI PSRAM`, `Custom` Partition Scheme + `arduino-littlefs-upload` plugin)

## 1. FreeRTOS Core Allocation & Multithreading
To ensure zero-latency emergency response, the firmware strictly separates hardware actuation from network transmission.

*   **Core 1: Hardware & Logic (High Priority)**
    *   **Hardware Interrupt (ISR):** Attached to the IR Flame Sensor (GPIO 4). Triggers instantly upon flame detection.
    *   **Sensor & Display Task:** Polls BME280 and SGP30 via I2C (`GPIO 8` SDA, `GPIO 9` SCL) at `100 kHz` every 1000ms, reads human presence (`presence`, `presence_type`: `"none"` | `"moving"` | `"stationary"`) and target distance (`cm`) from the HLK-LD2410C mmWave radar via `HardwareSerial(1)` (`256000` baud on RX `GPIO 18`, TX `GPIO 17`), and updates the **1.3" SH1106 I2C OLED Display** with live readings, system state, and presence type/distance. Maintains a Running Sum/Count for averaging (does not use arrays to save RAM).
    *   **State Machine Task:** Evaluates sensor data against the safety thresholds, triggers local GPIO actuators instantly, and passes payload data to Core 0.
*   **Core 0: Network & Publishing (Lower Priority)**
    *   **Network Task:** Waits for data from Core 1, formats it into JSON (including `temp`, `humidity`, `pressure`, `tvoc`, `eco2`, `flame`, `state`, `presence`, `presence_type`, and `distance_cm`), and transmits via Wi-Fi/MQTT or falls back to SPI **433 MHz LoRa SX1278 (`433E6`, Sync Word `0xF3`, CRC enabled)**.

## 2. Inter-Task Communication
*   **Mutex (Shared Memory):** A global `SensorSnapshot` struct holds the latest temperature, humidity, pressure, TVOC, eCO2, flame status, radar `presence` (boolean), `presenceType` (`PRESENCE_NONE` / `PRESENCE_MOVING` / `PRESENCE_STATIONARY`), and radar target `distance_cm` (`uint16_t`). The Mutex is locked briefly by the Sensor Task to update data, and by the State Machine to read it, preventing asynchronous data corruption.
*   **FreeRTOS Queue:** When a state changes or a publish interval is reached, Core 1 pushes a data packet into a Queue. Core 0 reads from this Queue to format the JSON and publish. This ensures network lag never blocks GPIO actuation.

## 3. Sensor Polling, Radar & Local OLED Display
*   **SGP30 & BME280:** Strictly polled at **1Hz (every 1 second)** to maintain the SGP30 MOX heater baseline.
*   **Averaging:** Temperature and TVOC use a continuous `sum` and `count` variable. Upon publishing during periodic modes, the sum is divided by the count, and variables reset to zero.
*   **HLK-LD2410C mmWave Radar:** Continuously parsed over `HardwareSerial(1)` at `256000` baud via `MyLD2410`. Classifies target status into **3 mutually exclusive categories** (`presence_type`) alongside backwards-compatible `presence` (`true`/`false`) and matching `distance_cm`:
    *   `"none"` (`presence: false`, `distance_cm: 0`) — No target detected (lab is empty).
    *   `"moving"` (`presence: true`, `distance_cm: movingTargetDistance()`) — Active movement (walking/working). Takes priority when both moving and stationary energy gates trigger simultaneously during motion.
    *   `"stationary"` (`presence: true`, `distance_cm: stationaryTargetDistance()`) — Still human target (sitting still, fainted, or breathing micro-motion, where standard PIR sensors turn off).
*   **1.3" SH1106 OLED Display (`U8g2`, locked @ `100 kHz` I2C):** Displays live Temperature, Humidity, TVOC/eCO2, active Safety State (`0–4`), and Radar Presence Type + Target Distance (`Radar:None (0cm)`, `Radar:Moving XXcm`, or `Rad:Stationary XXcm`).

## 4. State Machine Logic
*   **State 0 (Normal):** TVOC < 500 ppb AND Temp < 32°C AND Flame == 0
    *   *Outputs:* ARGB = GREEN | Fan = OFF | Sprinkler = OFF | Buzzer = OFF
*   **State 1 (Warning):** TVOC > 500 ppb AND Temp < 32°C AND Flame == 0
    *   *Outputs:* ARGB = YELLOW | Fan = ON | Sprinkler = OFF | Buzzer = BEEPING (2x / 2 sec)
*   **State 2 (Critical):** TVOC > 1500 ppb AND Flame == 0
    *   *Outputs:* ARGB = FLASHING YELLOW | Fan = ON | Sprinkler = OFF | Buzzer = BEEPING (2x / 1 sec)
*   **State 3 (Emergency):** Flame == 1 AND (Temp > 45°C OR Temp rising rapidly)
    *   *Outputs:* ARGB = FLASHING RED | Fan = OFF | Sprinkler (Atomizer) = ON | Buzzer = ON
*   **State 4 (Glitch):** Flame == 1 AND Temp < 30°C AND TVOC < 250 ppb
    *   *Outputs:* ARGB = BLUE | Fan = OFF | Sprinkler = OFF | Buzzer = OFF

## 5. Dynamic Publishing Rules (Edge-Triggered)
The firmware does not use absolute time (RTC). It uses relative uptime (`millis()`) to manage dual publishing modes:

*   **Mode A: Periodic Telemetry + Real-Time Radar Split (States 0 & 4)**
    *   Environmental Interval: **Every 3 minutes (180,000 ms)** — publishes the 3-minute averaged `temp`/`tvoc` alongside `humidity`, `pressure`, and `eco2`, and latches those environmental values.
    *   Real-Time Radar Transitions: Whenever `presence_type` changes (`"none"` ↔ `"moving"` ↔ `"stationary"`), immediately publishes the full `<node>/telemetry` JSON over MQTT with live `presence`, `presence_type`, and `distance_cm` paired with the latched 3-minute environmental values (without resetting the 3-minute averaging timer or triggering offline LoRa spam).
*   **Mode B: Real-Time Burst (States 1, 2, & 3)**
    *   Interval: **Every 1 second (1000 ms)**.
    *   Action: Publishes live 1Hz raw data over MQTT (and 433 MHz LoRa fallback).
*   **Edge-Trigger Override:** The exact millisecond the system transitions from any safety state to another, the ESP32 bypasses all timers and fires an **immediate MQTT (and LoRa fallback) payload**.

## 6. Backend Data Routing (Node-RED)
The JSON payload published by the ESP32 is managed by Node-RED using a Split-Routing strategy:
*   **Path 1 (WebSockets):** All incoming data is routed directly to the frontend dashboard for 1Hz real-time updates during an emergency.
*   **Path 2 (InfluxDB):** Data routed to the database passes through a Rate Limiting node (max 1 message per 10 seconds) to prevent TSDB disk bloat during burst mode.

## 7. Centralized Fleet Telegram Hub & Alert Routing (Node-RED)
All Telegram communication is handled exclusively by **one centralized Telegram Bot on Node-RED** (`node-red-contrib-telegrambot`). Neither the Main Node (`ESP32-S3-N16R8`) nor the Gateway Node (`Seeed Studio XIAO ESP32C3`) runs `UniversalTelegramBot`, polls `getUpdates`, or stores Telegram Bot Tokens / Chat IDs on-chip.

*   **Benefits:** Eliminates Telegram `409 Conflict` polling collisions across multiple boards, prevents duplicate hazard messages, and reclaims ~50–70 KB of RAM + TLS overhead on each ESP32.
*   **Always-On Alerting:** Alerts are always active via Node-RED (no enable/disable toggle in the ESP32 GUI that could be accidentally left off).
*   **Scalable Fleet MQTT Identity (`esp32_fleet`):** Every ESP32 authenticates to Mosquitto using the shared low-privilege **`esp32_fleet`** account (stored in git-ignored `data/config.json`) and identifies itself by its configured GUI **`Device Name`** (`<node>`, e.g., `lab_main_s3`, `lab_gateway_xiao`).
*   **Hazard Alerting & Rate Limiting (RBE):**
    *   **State-Change Filtering:** Node-RED evaluates `msg.payload.state` on `+/telemetry`, ignores steady-state 1 Hz repeats (Report-by-Exception), and dispatches instant Telegram + FCM alerts only when transitioning into States `1–4` or recovering to State `0`.
*   **Fleet Lifecycle & Interactive Commands (Single Bot for All Boards):**
    *   **Boot-Up IP & LWT Offline Alerts:** On MQTT connect, each ESP32 publishes retained `<node>/boot` (LAN IP, board type, SSID, RSSI, FW/FS version, LoRa status) and retained `<node>/online` (`"online"`), with an MQTT Last Will (`"offline"`). Node-RED notifies Telegram whenever a board boots online (with its IP) or unexpectedly drops offline.
    *   **OTA & Test/Periodic Alerts:** Each ESP32 publishes Remote GitHub OTA progress to `<node>/ota/status` and GUI **Send Test Message** / **`Alert Every`** periodic summaries to `<node>/alert`, which Node-RED relays to Telegram.
    *   **Live GUI Telegram Status:** Node-RED publishes retained `"connected"` / `"not_configured"` (and LWT `"offline"`) to **`nodered/telegram/status`**, which every ESP32 subscribes to in order to display an accurate live **Telegram Bot Connected / Disconnected** indicator on its web portal.
    *   **Fleet Commands:** Node-RED handles `/nodes`, `/status [node]`, `/sensors [node]`, `/health [node]`, `/ota <node>`, and `/help` (dispatching `{"cmd":"health"|"ota"|"reboot"}` on `<node>/cmd` and relaying `<node>/health` & `<node>/ota/status` replies).

## 8. File System (LittleFS) & Admin Dashboard
Both the Main Node and Gateway Node host an embedded **3-tab Admin Maintenance Portal** (plus Cookie-session Login) served from LittleFS (`WebServer` on port 80, Core 0), with Light/Dark theme support and `WIFI_AP_STA` fallback access (`192.168.4.1`).

### 3-Tab Embedded GUI Architecture
1.  **`Dashboard` (`/`) — Redesigned Full-Width Layout:**
    *   **Top Info Row:** IP address, Network status, active Safety State badge (plus LoRa 433 MHz radio status on Gateway).
    *   **Row 1 (Top, Side-by-Side):** **`Wi-Fi Credentials`** (left: SSID, Scan, Password) paired side-by-side with **`Authentication Process`** (right: change portal username/password).
    *   **Row 2 (Middle, Full-Width):** **`ESP32 Health`** (Main) / **`XIAO ESP32C3 Health & LoRa Receiver`** (Gateway) — metric cards arranged neatly across in an even horizontal row (`Internal Temp`, `Free Heap`, `WiFi RSSI`, `CPU Freq`, `Uptime`; plus `LoRa Packets RX` & `Last LoRa RSSI` on Gateway).
    *   **Row 3 (Bottom, Full-Width — Main Node ONLY, directly under Health):** **`Live Sensor Readings & Actuators`** polled via `GET /getSensors` — displays BME280 (`Temperature °C`, `Humidity %`, `Pressure hPa`), SGP30 (`TVOC ppb`, `eCO2 ppm`, with a one-click **`↻ Refresh SGP30`** button via `POST /refreshSgp30` to soft-reset SGP30, clear `/baseline.txt`, and run `IAQinit()` without rebooting the ESP32), `IR Flame`, `HLK-LD2410C Radar` (`Presence Type`: `None` / `Moving` / `Stationary` + `Target Distance cm`), and live actuator badges (`Exhaust Fan`, `Sprinkler / Atomizer`, `Buzzer`).
2.  **`IoT & Alerts` (`/iot`) — Merged IoT + Telegram Tab (Both Nodes):**
    *   *(Replaces the former separate `/iot` and `/telegram` pages; `/telegram` redirects to `/iot`.)*
    *   **Top Status Bar:** Two live badges — **`MQTT Broker`** (`Connected` / `Disconnected`) and **`Telegram Bot (Node-RED)`** (`Connected` / `Disconnected`, driven by retained `nodered/telegram/status`).
    *   **Device Settings:** Single **`Device Name`** field (`lab_main_s3`, `lab_gateway_xiao`, etc.). All broker connection mode, protocol, host, port, WS path, MQTT login, and Telegram Bot Token / Chat ID fields are removed from the UI.
    *   **Alert Settings (directly under Device Name):** Always-on Telegram alerts (no disable toggle), **`Alert Every`** periodic report timer (`seconds` / `minutes` / `hours`; `0 = disabled`), automatic alert summary chips, followed by **`Save & Apply`** and **`Send Test Message`** buttons.
    *   **Fleet Bot Commands Reference:** Table documenting `/nodes`, `/status`, `/sensors`, `/health`, `/ota`, and `/help`.
3.  **`System Update` (`/update`):**
    *   On-demand **`Check for Update`** button (Remote GitHub OTA with strict same-version guard) + manual Firmware (`.bin`) and LittleFS (`.bin`) upload.

### Non-Volatile Data & MQTT Credentials Strategy (Option 2)
Writing to flash memory briefly halts the CPU. On the Main Node, the `GPIO 4` flame ISR is detached briefly during flash writes to prevent watchdog faults:
*   **Hardcoded Public Broker Endpoint:** `wss://lab-mqtt.ikmaliman.my:443/mqtt` is compiled directly into `main_node.ino` and `gateway_node.ino` (public endpoint, zero secret exposure).
*   **Dynamic Configuration (`data/config.json`, git-ignored):** Stores Wi-Fi SSID/password, `deviceName`, `alertEveryVal` / `alertEveryUnit`, and the shared fleet MQTT credentials (`mqttUser: "esp32_fleet"`, `mqttPass`). Uploaded once via LittleFS and automatically backed up to RAM and restored across every LittleFS OTA update (`backupConfigs()` / `restoreConfigs()`), keeping zero secrets in Git and zero secrets inside compiled `.bin` OTA images.
*   **SGP30 Baseline (`/baseline.txt`, Main Node):** Saved hourly during clean-air operation (`STATE_NORMAL` && `TVOC < 200`) and purged automatically if stale after extended power-off.

### OTA Updates & Memory Persistence
The flash memory utilizes a custom partition table separating application logic from stored data.
*   **Data Persistence:** Web-based OTA updates only overwrite the Application partitions (`app0`/`app1`). The LittleFS Data partition remains completely untouched. Wi-Fi credentials, MQTT configs, and sensor baselines persist seamlessly across firmware updates.
*   **Safety OTA Interlock:** The firmware enforces a strict HTTP 403 Forbidden block on the `/update` POST route if the system is in any state other than `STATE_NORMAL`. This guarantees the ESP32 cannot be rebooted or blinded by an administrator during an active chemical leak or fire.

## 9. Firmware Updates & Memory Partitioning
The ESP32 flash memory is governed by a custom partition table separating the application code from the non-volatile data.

*   **OTA Updates:** Over-The-Air updates exclusively target the Application Partition (`app0`/`app1`). 
*   **Data Persistence:** The LittleFS Data Partition remains completely untouched during standard OTA updates. The `config.json` (network credentials) and `baseline.txt` (sensor calibration) persist across firmware versions, allowing the device to instantly reconnect to the network upon reboot without administrator intervention.
*   **OTA Interlock:** Web-based OTA updates are strictly rejected via a 403 HTTP status if the system is not in `STATE_NORMAL`, preventing system blindness during a safety incident.

## 10. Arduino IDE 2.3.11 Setup, Libraries & MQTT Payload Schema

### Main Node Board Configuration (`ESP32-S3-N16R8`)
*   **Board Package:** `esp32` by Espressif Systems (v3.x)
*   **Board:** `ESP32S3 Dev Module`
*   **Flash Size:** `16MB (128Mb)` (`QIO 80MHz`)
*   **PSRAM:** `OPI PSRAM` (8 MB Octal PSRAM)
*   **Partition Scheme:** `Custom` (uses `firmware/main_node/partitions.csv` with dual 4 MB OTA slots + 2 MB LittleFS)
*   **Filesystem Uploader:** `arduino-littlefs-upload` VSIX plugin (`Ctrl + Shift + P` -> `Upload LittleFS to Pico/ESP8266/ESP32`)

### Gateway Node Board Configuration (`Seeed Studio XIAO ESP32C3`)
*   **Board:** `XIAO_ESP32C3` (under `esp32` by Espressif Systems v3.x)
*   **USB CDC On Boot:** `Enabled`
*   **Flash Size:** `4MB (32Mb)`
*   **Partition Scheme:** `Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)` *(ensures TLS + WebServer + WSS MQTT + LoRa fit in dual OTA slots with LittleFS support)*
*   **LoRa SPI Initialization:** `SPI.begin(4, 5, 6, 7);` (`SCK=D2`, `MISO=D3`, `MOSI=D4`, `CS=D5`) followed by `LoRa.setPins(7, 3, 10);` (`CS=D5`, `RST=D1`, `DIO0=D10`) at `433E6`
*   **GitHub OTA Auto-Build:** `.github/workflows/build-gateway.yml` compiles `firmware/gateway_firmware.bin`, packs `firmware/gateway_littlefs.bin`, and syncs `firmware/gateway_version.json` on pushes to `firmware/gateway_node/**`.

### Required Libraries
| Subsystem | Library | Author / Maintainer | Notes |
| :--- | :--- | :--- | :--- |
| **BME280** | `Adafruit BME280 Library` | Adafruit | I2C (`0x76`/`0x77`) |
| **SGP30** | `Adafruit SGP30 Sensor` | Adafruit | I2C (`0x58`), 1 Hz polling |
| **1.3" OLED (SH1106)** | `U8g2` | olikraus | `U8G2_SH1106_128X64_NONAME_F_HW_I2C` (`0x3C`) |
| **HLK-LD2410 Radar** | `MyLD2410` | Iavor Veltchev | `HardwareSerial(1)` at `256000` baud (`RX=18`, `TX=17`) |
| **LoRa SX1278 (433 MHz)** | `LoRa` | Sandeep Mistry | `SPI.begin(12, 13, 11, 10)` + `LoRa.setPins(10, 14, 15)` at `433E6` |
| **WS2812B ARGB LED** | `Adafruit NeoPixel` | Adafruit | Data on `GPIO 21` |
| **Embedded Web Portal** | `WebServer` + `LittleFS` | Espressif Core 3.x | Bundled with `esp32` core; serves 3-tab GUI (`Dashboard`, `IoT & Alerts`, `System Update`) |
| **JSON, MQTT & WSS** | `ArduinoJson` (v7.x) + `PubSubClient` + `WebSockets` | Benoit Blanchon / Nick O'Leary / Links2004 | `mqtt.setBufferSize(512)`; connects via `wss://lab-mqtt.ikmaliman.my:443/mqtt` using `esp32_fleet` |
| **Telegram Bot** | *(Removed from ESP32)* | Handled by Node-RED | Do **not** install `UniversalTelegramBot` on ESP32; all Telegram I/O runs centrally on Node-RED (`node-red-contrib-telegrambot`) |

### Fleet MQTT Payload Schemas (Main Node & Gateway Node)

**1. Telemetry (`<node>/telemetry` — MQTT & LoRa Fallback):**
```json
{
  "node": "lab_main_s3",
  "state": 0,
  "temp": 26.4,
  "humidity": 58.2,
  "pressure": 1011.5,
  "tvoc": 45,
  "eco2": 412,
  "flame": 0,
  "presence": true,
  "presence_type": "moving",
  "distance_cm": 124,
  "uptime_s": 3600
}
```
*   `presence_type` enum values: **`"none"`** (`presence: false`, `distance_cm: 0`), **`"moving"`** (`presence: true`, moving distance in cm; takes priority if both gates trigger), or **`"stationary"`** (`presence: true`, stationary/breathing distance in cm). Legacy `presence` boolean is always kept in sync for backwards compatibility. Payload size (~187 bytes) fits safely inside the 255-byte SX1278 LoRa packet limit and is forwarded verbatim by the Gateway Node (`via: "lora_gateway"`, `lora_rssi`).

**2. Boot-Up Online Notice (`<node>/boot` — Retained, triggers Telegram IP notification):**
```json
{
  "node": "lab_main_s3",
  "board": "ESP32-S3-N16R8",
  "ip": "192.168.1.50",
  "ssid": "LabWiFi",
  "rssi": -58,
  "fw": 1.4,
  "fs": 1.3,
  "lora_ready": true
}
```

**3. Online / LWT (`<node>/online` — Retained):** `"online"` on connect; MQTT LWT publishes `"offline"` on drop.

**4. Live Health Reply (`<node>/health` — in response to `<node>/cmd`):**
```json
{
  "node": "lab_gateway_xiao",
  "ip": "192.168.1.51",
  "chip_temp": 41.5,
  "free_heap_kb": 195,
  "free_psram_kb": 0,
  "rssi": -61,
  "cpu_mhz": 160,
  "uptime_s": 7200,
  "fw": 1.1,
  "fs": 1.1,
  "lora_ready": true,
  "lora_rx_count": 14,
  "lora_rssi": -74
}
```

**5. OTA Progress (`<node>/ota/status`) & GUI Test/Periodic Alerts (`<node>/alert`):**
```json
{ "node": "lab_main_s3", "status": "up_to_date", "message": "System is already up to date (Firmware v1.4, LittleFS v1.3)." }
```
```json
{ "node": "lab_main_s3", "type": "test", "message": "Test alert from lab_main_s3 (IP: 192.168.1.50)" }
```

**6. Inbound Node-RED Fleet Commands (`<node>/cmd`) & Bot Status (`nodered/telegram/status`):**
*   Node-RED → ESP (`<node>/cmd`): `{"cmd":"health"}`, `{"cmd":"ota"}`, or `{"cmd":"reboot"}`
*   Node-RED → All ESPs (`nodered/telegram/status`, retained): `"connected"`, `"not_configured"`, or `"offline"` (LWT)