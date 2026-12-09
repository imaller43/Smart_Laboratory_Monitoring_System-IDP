# Project Proposal: IoT-Based Smart Laboratory Safety Monitoring System

## 1. Project Description
This project aims to develop an IoT-based smart laboratory safety monitoring system for real-time monitoring of laboratory environmental conditions. The microcontroller integrated with suitable sensors will be used to monitor temperature, humidity, air quality, and potential hazardous conditions. The collected data will be displayed locally and transmitted to an IoT platform for remote monitoring. When abnormal conditions are detected, the system will provide visual and audible alerts. The developed prototype will be tested under different conditions to evaluate its monitoring performance, response time, and overall functionality.

## 2. Project Overview
Laboratories containing chemicals, specialized equipment, and hazardous materials require strict environmental monitoring. This project aims to design and develop a low-cost, professional-grade IoT safety monitoring system. It goes beyond simple thresholds by implementing Machine Learning for anomaly detection, a hybrid control architecture for absolute fail-safe reliability, and a modern decoupled cloud microservices architecture.

## 3. Core Features & System Upgrades
*   **Real-Time Environmental Monitoring:** Continuous tracking of Temperature, Humidity, Barometric Pressure, and Air Quality (TVOC/eCO2).
*   **Sensor Fault Tolerance (Sensor Fusion):** Cross-references multiple sensors using hardcoded logic to distinguish between a real fire, a chemical leak, or a broken/short-circuited sensor, preventing false alarms.
*   **Absolute Fail-Safe Architecture:** Uses unbreakable C++ "Hardcoded Rules" on the edge to guarantee immediate alarm triggering in emergencies, regardless of network status.
*   **Captive Web Portal (LittleFS):** Zero hardcoded Wi-Fi/MQTT secrets in source code. A streamlined 3-tab embedded Admin Portal (`Dashboard` with live sensor/health cards, unified `IoT & Alerts` with hardcoded Azure broker endpoint and always-on Node-RED alert settings, and `System Update`) stores local config persistently in Flash memory.
*   **Centralized Fleet Telegram Hub with Radio Fallback:** One single Telegram Bot hosted on Node-RED manages all hazard alerts, boot-up IP notifications, online/offline LWT status, OTA progress, and multi-board commands (`/nodes`, `/status`, `/sensors`, `/health`, `/ota`) over MQTT (`esp32_fleet`), freeing ESP32 nodes from on-chip Telegram TLS overhead while a 433 MHz LoRa radio fallback guarantees delivery during primary Wi-Fi outages.

---

## 4. Hardware Architecture & Budget (Pro-Tier Setup)

**Microcontroller:**
*   **ESP32 ESP32-S3-N16R8 (38-pin, Type-C) (~RM 25):** The dual-core brain of the system, handling I2C sensors, LittleFS storage, and Wi-Fi communication simultaneously. **For Data Logger**
*   **Seeed Studio XIAO ESP32C3 (~RM 25):** Industrial-grade ultra-compact RISC-V microcontroller with metal RF shielding and an external U.FL Wi-Fi antenna. Serves as the 24/7 LoRa-to-Cloud Fallback Gateway to receive emergency alerts from the Main ESP32-S3 and forward them to the cloud when primary lab Wi-Fi is unavailable.

**Input Sensors (Digital I2C & UART):**
*   **SGP30 Sensor (RM 30):** Factory-calibrated digital sensor for highly accurate TVOC (Toxic Gas) and eCO2 readings without analog noise.
*   **BME280 Sensor (RM 31):** High-speed digital I2C sensor for Temperature, Humidity, and Pressure.
*   **HLK-LD2410C mmWave Radar (RM 26):** Advanced 24GHz radar sensor (2.54mm pin pitch variant) that categorizes human presence into **`none`** (lab empty), **`moving`** (walking/working), and **`stationary`** (sitting still, fainted, or breathing micro-motion where standard PIR sensors turn off) with live target distance (`cm`).
*   **IR Flame Sensor (RM2):** Instant optical detection of an active fire.

**Output, Actuators & Communications:**
*   **2 x LoRa Communication Module (SX1278 433 MHz) (RM 26 each):** Acts as an independent radio-frequency fallback to transmit emergency payloads to a secondary gateway if the primary lab Wi-Fi fails.
*   **2-Channel 5V Relay Module (RM 4):** Controls higher-power devices (like the Exhaust Fan).
*   **Small 5V DC Exhaust Fan (~RM 10):** Used to simulate emergency ventilation (clearing gas leaks).
*   **Active Buzzer (RM 3):** The loud physical siren for evacuation alerts.
*   **ARGB LED Module / WS2812B (RM 20):** A smart, color-changing addressable LED for the presentation model. Uses only 1 data pin to show visual states (Green = Safe, Yellow = Warning, Red = Fire).
*   **5V Ultrasonic Atomizer / Humidifier Module (~RM 10):** A creative and safe way to simulate an emergency "Water Sprinkler" system for the presentation diorama. Instead of spraying real water that could damage electronics, it generates a visible, safe cool mist when a fire is detected!
*   **1.3" I2C OLED Display (SH1106 Driver) (~RM 15):** Mounted on the device to show live environmental status, safety state, and radar presence/distance.
*   **LM2596S Step-Down Converter** : To convert 12V to 5V for the ESP32 and other components.
*   **2 x AMS1117-3.3V Step-Down Module** : Dedicated isolated 5V-to-3.3V regulators for the LoRa SX1278 modules on both the Main Node and Gateway Node.

*Estimated Hardware Total: ~RM 207 (Well within the RM 350 budget, leaving room for professional casing and power supplies).*

---

## 5. System Logic & Emergency Conditions (Sensor Fusion)

The system relies on "Sensor Fusion" (combining data from multiple sensors) to make intelligent edge decisions and avoid false alarms. The outputs (Fan, Sprinkler, Alarm, ARGB LED) are controlled by the following logic matrix:

### State 0: Normal / Safe
*   **Condition:** Gas TVOC < 500 ppb AND Temperature < 32°C AND Flame == 0
*   **Outputs:** ARGB LED = **GREEN** | Fan = OFF | Sprinkler = OFF | Buzzer = OFF
*   **Action:** System passively logs data to the database.

### State 1: Minor Chemical Leak (Warning)
*   **Condition:** Gas TVOC > 500 ppb AND Temperature < 32°C AND Flame == 0
*   **Outputs:** ARGB LED = **YELLOW** | Fan = **ON** | Sprinkler = OFF | Buzzer = **BEEPING 2 TIMES, 2 SECONDS APART**
*   **Action:** The ESP32 instantly forces the exhaust fan on to clear the toxic air. A Telegram Warning payload is routed to Node-RED. 

### State 2: Severe Toxic Leak (Critical)
*   **Condition:** Gas TVOC > 1500 ppb AND Flame == 0
*   **Outputs:** ARGB LED = **FLASHING YELLOW** | Fan = **ON** | Sprinkler = OFF | Buzzer = **BEEPING 2 TIMES, 1 SECOND APART**
*   **Action:** The lab must be evacuated. Fan runs at full speed to clear the deadly gas. Sprinkler is off (water doesn't help gas leaks). Telegram Emergency Alert payload routed to Node-RED.

### State 3: Confirmed Fire (Emergency)
*   **Condition:** Flame == 1 AND (Temperature > 45°C OR Temp rising rapidly)
*   **Outputs:** ARGB LED = **FLASHING RED** | Fan = **OFF** | Sprinkler (Atomizer) = **ON** | Buzzer = **ON**
*   **Action:** The Exhaust Fan is instantly forced OFF to stop feeding the fire with fresh oxygen. The Ultrasonic Atomizer ("Sprinkler") turns ON to suppress the fire. The buzzer sounds. Telegram Emergency Alert payload routed to Node-RED.

### State 4: Sensor Glitch / False Alarm
*   **Condition:** Flame == 1 AND Temperature < 30°C AND Gas TVOC < 250 ppb
*   **Outputs:** ARGB LED = **BLUE** | Fan = OFF | Sprinkler = OFF | Buzzer = OFF
*   **Action:** The ESP32 standard logic identifies a physical impossibility (a fire with no heat and no smoke). It forces the outputs off, ignores the flame sensor, and pushes a maintenance alert payload to Node-RED to notify administrators of a broken sensor.

---

## 6. Modern Decoupled Cloud Architecture

This system utilizes a highly scalable, decoupled microservices approach:

1.  **Ingestion (Edge):** The Main ESP32 (`ESP32-S3-N16R8`) reads sensors and publishes telemetry, boot-up LAN IP (`<node>/boot`), online/LWT status (`<node>/online`), health, OTA status, and periodic/test alerts over WSS MQTT (`wss://lab-mqtt.ikmaliman.my/mqtt`) using the shared low-privilege `esp32_fleet` account on the Azure Mosquitto broker.
2.  **Multistage Radio Fallback:** If the primary lab Wi-Fi drops, the Main ESP32 broadcasts emergency payloads via 433 MHz LoRa SX1278 to the Secondary Gateway (`Seeed Studio XIAO ESP32C3`) located on a separate network, which publishes the payload to the same Azure Mosquitto broker.
3.  **Middleware, Fleet Telegram Hub & Logic (Node-RED):** Node-RED runs on the Azure VM, subscribes to wildcard fleet MQTT topics (`+/telemetry`, `+/boot`, `+/online`, `+/health`, `+/ota/status`, `+/alert`), hosts the **single centralized Telegram Bot** for all connected boards (sending RBE hazard/recovery alerts, boot-up IP notices, offline LWT warnings, OTA updates, and answering `/nodes`, `/status`, `/sensors`, `/health`, `/ota` commands), broadcasts retained `nodered/telegram/status` back to every ESP32 GUI, and pushes browser notifications via FCM.
4.  **Storage Layer:** Node-RED writes the processed historical data to a time-series database (e.g., **InfluxDB** or **MySQL**) residing on the VM.
5.  **API Layer:** Node-RED exposes custom HTTP REST API endpoints (`/api/data`) to securely serve database queries.
6.  **Presentation (Frontend):** A responsive, custom dashboard built with a modern web framework (React/Vue) and hosted separately on **Netlify**. The Netlify frontend makes API calls to Node-RED to visualize the data.

---

## 7. Team Task Delegation (4 Members)

1.  **Hardware & Embedded Engineer:** 
    *   Wiring the I2C bus, power management, physical casing, and the LoRa radio module.
    *   Programming the Main Node (`ESP32-S3-N16R8`) and Gateway Node (`Seeed Studio XIAO ESP32C3`) in C++, implementing the 3-tab LittleFS Admin Portal (`Dashboard` with Main Node live sensor cards, merged `IoT & Alerts`, `System Update`), and publishing fleet MQTT topics (`esp32_fleet`).
2.  **Control Logic Developer:** 
    *   Designing the Sensor Fusion logic matrix.
    *   Writing the hardcoded C++ fallback rules (States 0 through 4) to ensure the ESP32 processes edge emergencies instantly.
3.  **Cloud Backend Engineer:** 
    *   Deploying the Azure Linux VM (`Standard_B2ats_v2`), Dockerizing Mosquitto (`esp32_fleet` ACL), Node-RED, InfluxDB v2, and Cloudflare Tunnel.
    *   Writing Node-RED flows for telemetry routing, InfluxDB writes, REST/WebSocket APIs, FCM push, and the **Centralized Fleet Telegram Hub** (single bot managing multi-board alerts, boot-up IP notices, LWT offline warnings, OTA status, `nodered/telegram/status`, and interactive fleet commands — see `backend/README.md`).
4.  **Frontend/UI Developer:** 
    *   Designing the interactive web dashboard (React/Vue or Any other frameworks).
    *   Deploying the dashboard to Netlify and connecting it to the Node-RED API.

## 8. Power Architecture & Delivery (Multi-Rail Setup)

To prevent the ESP32-S3 from crashing or entering a brownout reset loop during a State 3 emergency, the hardware relies on a highly decoupled "Multi-Rail" power architecture to safely distribute heavy current loads. 

**1. Main Power Supply & Step-Down**
*   The system is powered by an external 12V 2A power adapter.
*   This input routes directly into an **LM2596S Step-Down Converter**, manually tuned to **5.10V** (unloaded) to compensate for voltage droop under load.
*   This 5.0V output connects to the **VIN / 5V pin** on the ESP32-S3 to power the microcontroller itself.

**2. High-Power 5.0V Rail (External)**
The following high-current components pull their VCC/5V power directly from the LM2596S converter, bypassing the ESP32-S3's onboard regulator entirely:
*   5V Ultrasonic Atomizer / Humidifier
*   5V DC Exhaust Fan
*   2-Channel Relay Module (VCC/JD-VCC pins)
*   ARGB WS2812B LED Module
*   HLK-LD2410 mmWave Radar (Requires stable 5V for reliable detection)

**3. Dedicated LoRa 3.3V Rail (Hardware Fallback Stability)**
To ensure peak radio transmission spikes do not overload the microcontroller, the LoRa module runs on its own isolated power supply:
*   A tiny **AMS1117-3.3V Step-Down Module** takes input from the 5.0V rail and outputs 3.3V strictly to the **LoRa SX1278 VCC pin**.

**4. Low-Power 3.3V Logic Rail (Internal)**
The ESP32-S3's internal 3.3V pin is reserved strictly for lightweight, low-current digital sensors and 3.3V-referenced triggers:
*   BME280 Sensor
*   SGP30 Sensor
*   1.3" I2C OLED Display (SH1106)
*   IR Flame Sensor
*   Active Buzzer Module (Low-Level Trigger — requires 3.3V VCC so 3.3V GPIO HIGH turns it OFF)

**5. Common Ground (Critical Requirement)**
To ensure digital logic signals (I2C, SPI, UART, HIGH/LOW triggers) pass successfully between the ESP32-S3 and the external components, all system grounds (ESP32-S3 GND, LM2596S GND, AMS1117 GND, and Sensor GNDs) must be physically tied together into a single common ground.

---

## 9. ESP32-S3 GPIO Pinout Configuration

The system utilizes the ESP32-S3's flexible GPIO matrix. The mapping below strategically avoids all system-reserved "strapping pins" (GPIO 0, 3, 45, 46) to guarantee safe booting and reliable hardware execution.

| Component / Function | Component Pin Name | ESP32-S3 GPIO | Notes & Safety Checks |
| :--- | :--- | :--- | :--- |
| **Shared I2C Bus** | SDA | **GPIO 8(PIN 8)** | Connect BME280, SGP30, and OLED SDA here. |
| (Sensors & Display) | SCL | **GPIO 9(PIN 9)** | Connect BME280, SGP30, and OLED SCL here. |
| **HLK-LD2410 Radar** | TX (Transmit) | **GPIO 18(PIN 18)** | **Cross-wire:** Radar TX connects to ESP32 RX. |
| (UART Serial) | RX (Receive) | **GPIO 17(PIN 17)** | **Cross-wire:** Radar RX connects to ESP32 TX. |
| **LoRa SX1278** | SCK (Clock) | **GPIO 12(PIN 12)** | Standard SPI clock. |
| (SPI Bus) | MISO (Data In) | **GPIO 13(PIN 13)** | Standard SPI data in. |
| | MOSI (Data Out) | **GPIO 11(PIN 11)** | Standard SPI data out. |
| | CS / NSS (Chip Select)| **GPIO 10(PIN 10)** | Tells the LoRa module to listen. |
| | RST (Reset) | **GPIO 14(PIN 14)** | Resets the LoRa module on boot. |
| | DIO0 (Interrupt) | **GPIO 15(PIN 15)** | Triggers the ESP32 when a radio packet arrives. |
| **IR Flame Sensor** | D0 / OUT (Digital Out) | **GPIO 4(PIN 4)** | Simple HIGH/LOW digital input. |
| **Exhaust Fan Relay** | IN1 (Relay Channel 1) | **GPIO 5(PIN 5)** | Triggers the 5V fan (State 1 & 2). |
| **Atomizer Relay** | IN2 (Relay Channel 2) | **GPIO 6(PIN 6)** | Triggers the water sprinkler (State 3). |
| **Active Buzzer** | I/O or SIG | **GPIO 7(PIN 7)** | Simple HIGH/LOW digital output. |
| **ARGB LED (WS2812B)** | DIN (Data In) | **GPIO 21(PIN 21)** | Uses the FastLED or Adafruit NeoPixel library. |

---

## 10. Gateway Node (Seeed Studio XIAO ESP32C3) Wiring & Architecture

The fallback Gateway Node uses the **Seeed Studio XIAO ESP32C3** paired with a second **LoRa SX1278 (433 MHz)** module and a dedicated **AMS1117-3.3V** regulator.
*   **External Wi-Fi Antenna:** The included 2.4 GHz U.FL FPC antenna **must be snapped onto the U.FL socket** (between the `R` and `B` buttons) before powering on, as the XIAO ESP32C3 has no onboard ceramic antenna.
*   **Strapping-Safe Custom SPI (`SPI.begin(4, 5, 6, 7)`):** The pin mapping below intentionally avoids all ESP32-C3 boot strapping pins (`D0 / GPIO 2`, `D8 / GPIO 8`, `D9 / GPIO 9`) so the Gateway always boots reliably after power outages.
*   **Isolated RF Power:** Powered via a 5V USB-C wall adapter; the XIAO's **`5V` pin** feeds the dedicated **AMS1117-3.3V** regulator (decoupled with 10µF + 0.1µF input and 22µF Tantalum + 0.1µF output capacitors) to supply clean 3.3V to the LoRa SX1278 without heating the XIAO's internal regulator.

| Component / Function | Component Pin | XIAO ESP32C3 Pin (GPIO) | Notes & Wiring Instructions |
| :--- | :--- | :--- | :--- |
| **LoRa SX1278** | SCK (Clock) | **`D2` (GPIO 4)** | Custom SPI clock (strapping-safe). |
| (SPI Bus) | MISO (Data In) | **`D3` (GPIO 5)** | Custom SPI data in (strapping-safe). |
| | MOSI (Data Out) | **`D4` (GPIO 6)** | Custom SPI data out (strapping-safe). |
| | CS / NSS (Chip Select) | **`D5` (GPIO 7)** | Selects the LoRa module on the SPI bus. |
| | RST (Reset) | **`D1` (GPIO 3)** | Resets the LoRa module on boot. |
| | DIO0 (Interrupt) | **`D10` (GPIO 10)** | Triggers hardware interrupt when an alert packet arrives. |
| **Isolated RF Power** | AMS1117 `VIN` | **`5V` Pin** | Outputs ~4.8V from USB-C VBUS to feed AMS1117-3.3V. |
| | LoRa `VCC` | *AMS1117 `VOUT` (3.3V)* | Powered strictly from external AMS1117 (leave XIAO `3V3` pin unloaded). |
| **Common Ground** | AMS1117 & LoRa `GND` | **`GND` Pin** | Tie XIAO `GND`, AMS1117 `GND`, capacitors, and LoRa `GND` together. |