# A3 INOTEK Poster Plan & Content Draft
**Project:** IoT-Based Smart Laboratory Safety Monitoring System (IDP)  
**Target Template:** `docs/Poster/Poster INOTEK Template 2025.pptx` (UTeM — FTKEK)  
**Paper Size:** A3 Portrait (Template slide size: `26.67 × 35.56 cm` / PowerPoint A3 preset)

---

## 1. Template Audit & A3 Layout Plan

### Findings from `Poster INOTEK Template 2025.pptx`
* **Slide Format:** Portrait A3 (`26.67 × 35.56 cm`), using `Tenorite` typography and UTeM/FTKEK branding (`#000099` navy accent, subtle light-blue tech vector background).
* **Header Items Requiring Update:**
  * `TextBox 4` currently says **`2025`** (overlaying an older 2023 banner image) → update to the current exhibition year if needed.
  * `TextBox 18` currently says **`IDP (Sem 2 2024-2025)`** → update to your current academic semester.
  * `Table 11` Row 1 lists `Name 1, Name 2, Name 3` and `*Contact Person: xxx@utem.edu.my` → update with all **4 team members**, **supervisor name** (if required by FTKEK), and the **leader's UTeM email**.
* **Structure Adaptation (6 → 7 Sections):**
  * The raw template has **6 headings** inside a 2-column table (`Col 0 = 11.03 cm` left, `0.67 cm` gutter, `Col 2 = 12.73 cm` right).
  * Because your poster requires **7 sections** (inserting **5. Product Architecture**), placing the architecture diagram inside the **wider right column (`12.73 cm`)** gives the best visual balance and readability on A3.
  * **Space Optimization Tip:** Tighten Row 1 (Author strip) from `5.32 cm` down to `~2.8–3.2 cm` and tighten section header fonts from `21 pt` to `16–17 pt` (with `#000099` accent bars). This reclaims **~3.5 cm** of vertical height so the architecture diagram and fusion table remain large and crisp.

### Recommended A3 Visual Wireframe

```text
+-------------------------------------------------------------------+
|  [INOTEK + UTeM Logo]       [YEAR]        [FTKEK Logo]            |
|                                           [IDP (Sem X 202X-202X)] |
+-------------------------------------------------------------------+
|  IOT-BASED SMART LABORATORY SAFETY MONITORING SYSTEM              |  <- 28–32 pt Bold
|  WITH MULTI-SENSOR FUSION & LORA EMERGENCY FAILOVER               |
+-------------------------------------------------------------------+
|  Member 1, Member 2, Member 3, Member 4 | Supervisor: ...         |  <- 13–15 pt
|  FACULTY OF ELECTRONICS AND COMPUTER TECHNOLOGY AND ENGINEERING   |  <- 12–13 pt #000099
|  *Contact Person: leader@student.utem.edu.my                      |
+--------------------------------+---+------------------------------+
| LEFT COLUMN (11.03 cm)         | G | RIGHT COLUMN (12.73 cm)      |
|                                | U |                              |
| [1. PROJECT DESCRIPTION]       | T | [4. PRODUCT FEATURES]        |
|  - Concise paragraph (~80 w)   | T |  - 2x2 Compact Feature Grid  |
|  - Survey highlight pill bar   | E |    (Sensing, Mitigation,     |
|    (N=113: 84.8% blind spot)   | R |     Connectivity, Cloud/UI)  |
|                                |   |                              |
| [2. OBJECTIVES]                |   | [5. PRODUCT ARCHITECTURE]    |
|  - 4 measurable bullet goals   |   |  - Clean 4-Layer Architecture|
|                                |   |    Diagram (Edge -> LoRa/WiFi|
| [3. NOVELTY & INVENTIVENESS]   |   |    -> Azure Cloud -> UI/Bot) |
|  - 4 key engineering novelties |   |  - Compact Spec/Photo Strip  |
|  - Compact 5-State Sensor      |   |    (Main/GW PCB or Dashboard)|
|    Fusion Matrix Table         |   |                              |
|                                |   | [6. POTENTIAL OF             |
|                                |   |     COMMERCIALIZATION]       |
|                                |   |  - RM 207 BOM vs <RM 1,000   |
|                                |   |  - Target markets & SaaS     |
|                                |   |  - Optional QR Code to Live  |
|                                |   |    Netlify Guest Dashboard   |
|                                |   |                              |
|                                |   | [7. REFERENCES]              |
|                                |   |  - 5 IEEE citations (9 pt)   |
+--------------------------------+---+------------------------------+
```

### A3 Typography & Color Guidelines
| Element | Font (`Tenorite` / `Segoe UI`) | Size | Color |
| :--- | :--- | :--- | :--- |
| **Poster Title** | Bold, Uppercase | `28–32 pt` | `#0F172A` (Dark Slate) |
| **Authors / Faculty** | Bold / Regular | `12–15 pt` | `#0F172A` / `#000099` (UTeM Navy) |
| **Section Headings (1–7)** | Bold, Uppercase | `15–17 pt` | White text on `#000099` bar (or `#000099` with bottom underline) |
| **Body Copy & Bullets** | Regular + Bold lead-ins | `10.5–11.5 pt` | `#1E293B` (Line spacing `1.1–1.15`) |
| **Table / Diagram Labels** | Regular / SemiBold | `8.5–10 pt` | `#1E293B` with status accents (Green `#16A34A`, Amber `#D97706`, Red `#DC2626`, Blue `#2563EB`) |
| **References** | Regular | `8.5–9.5 pt` | `#334155` |

---

## 2. Important Doc Sync Audit (Before Designing!)

Reviewing `BluePrint.md`, `hardware.md`, `firmware.md`, `backend/README.md`, `frontend/README.md`, `EasyEDA_PCB_Design_Guide.md`, `main_node.ino`, and `docs/Diagram/Block Diagram.drawio` revealed **4 discrepancies** between early proposal docs and your finalized implementation. **Use the finalized column on your poster** so it matches your live demo and avoids Q&A contradictions:

| Item | Outdated (Early Proposal / Drawio) | Final Implemented System (Use on Poster!) |
| :--- | :--- | :--- |
| **Gateway MCU** | ESP32-C3 Super Mini | **Seeed Studio XIAO ESP32C3** (with external U.FL 2.4 GHz FPC antenna & custom `40×68 mm` PCB) |
| **MQTT Broker** | EMQX / MySQL | **Eclipse Mosquitto 2.0** + **Node-RED 4.0** + **InfluxDB v2.7** (Dockerized on Azure VM behind Cloudflare Zero Trust Tunnel) |
| **Web Frontend** | React / Vue | **Modular Vanilla HTML5 / CSS3 / ES6 JavaScript** (Chart.js 4.4.7, SheetJS `.xlsx`, Clerk Admin Auth) hosted on **Netlify** |
| **Anomaly Logic** | Early overview mentions "Machine Learning" | **Deterministic C++ 5-State Multi-Sensor Fusion + Rapid $\Delta T$ ($\ge 2.5^\circ\text{C/s}$) Detection** on Core 1 *(Do not claim ML is running now; keep AI/ML predictive maintenance strictly as future Phase 2 roadmap if asked!)* |

---

## 3. Understanding "Novelty & Inventiveness" (INOTEK Rubric Guide)

Evaluators at INOTEK score **Novelty & Inventiveness** on two distinct questions:
1. **Novelty ("What is NEW compared to existing lab alarms or standard student IoT kits?")**
   * Conventional lab safety relies on isolated, single-sensor buzzers (high false-alarm rate, zero remote visibility) or basic single-Wi-Fi IoT demos that go blind the moment campus Wi-Fi drops.
   * Your system introduces an **integrated fail-safe safety node** uniting **5-state multi-sensor fusion (with glitch rejection)**, **24 GHz mmWave micro-motion presence detection**, **433 MHz LoRa RF emergency failover**, and **dual custom PCBs** at a sub-RM 210 hardware cost.
2. **Inventiveness ("What non-obvious, clever engineering solved real-world failure modes?")**
   * **Hardware-level brownout & latency prevention:** Dual-Core FreeRTOS separation (`Core 1` hardwired safety ISR vs. `Core 0` network stack) + Star-Ground multi-rail custom PCBs with dedicated `AMS1117-3.3V` RF regulators.
   * **Context-aware physics-based actuation:** Automatically **forces the exhaust fan OFF** during a confirmed fire (`State 3`) to starve flames of oxygen, while running it **ON** during toxic leaks (`States 1–2`), and rejects impossible flame-only spikes as `State 4: Sensor Glitch`.
   * **Zero-conflict scalable fleet architecture:** Centralizing Telegram on Node-RED (`esp32_fleet` least-privilege ACL) removes `409 Conflict` polling collisions and frees ~50–70 KB RAM per node, while a strict **HTTP 403 OTA Safety Interlock** prevents firmware reboots during active emergencies.

---

## 4. Complete Ready-to-Use Poster Content Draft

### Poster Header
* **Recommended Title:**  
  **IoT-BASED SMART LABORATORY SAFETY MONITORING SYSTEM WITH MULTI-SENSOR FUSION AND LoRa EMERGENCY FAILOVER**  
  *(Shorter alternative if you want larger 32–34 pt text: **SMART IoT LABORATORY SAFETY MONITORING SYSTEM WITH SENSOR FUSION & LoRa FAILOVER**)*
* **Authors:** `[Member 1 Name], [Member 2 Name], [Member 3 Name], [Member 4 Name]` *(+ Supervisor if required)*
* **Affiliation:** `FACULTY OF ELECTRONICS AND COMPUTER TECHNOLOGY AND ENGINEERING (FTKEK), UTeM`
* **Contact:** `*Contact Person: [email]@student.utem.edu.my`

---

### Section 1: PROJECT DESCRIPTION
*(Target: ~85 words — fits cleanly in top-left `11.03 cm` column)*

Academic and research laboratories housing volatile chemicals, flammable materials, and sensitive instrumentation frequently rely on manual inspections or standalone local alarms, leaving rooms vulnerable when unattended. Our field survey ($N = 113$: 46 technical/academic staff, 67 students) revealed that **84.8%** of staff experience difficulties detecting hazards in unattended labs, and **84.8%** identify Wi-Fi outages as their primary concern for wireless safety systems. This project develops a low-cost, fail-safe **IoT Smart Laboratory Safety Monitoring System** integrating dual-core edge sensor fusion (`ESP32-S3`), autonomous hazard mitigation, **433 MHz LoRa** emergency failover (`XIAO ESP32C3`), and a decoupled cloud dashboard with centralized Telegram alerting.

> **Suggested Mini Visual Strip (3 KPI Badges under Section 1):**  
> **`84.8%`** Staff cite unattended lab blind spots | **`84.8%`** Fear Wi-Fi outage failure | **`88.1%`** Student adoption support *(Survey, $N = 113$)*

---

### Section 2: OBJECTIVES
*(Target: ~65 words — 4 crisp, measurable engineering goals)*

1. **To design and fabricate** a low-cost, dual-PCB IoT laboratory monitoring prototype (`ESP32-S3-N16R8` Main Node and `XIAO ESP32C3` Gateway) integrating climate, TVOC/eCO2, optical flame, and 24 GHz mmWave radar sensors.
2. **To implement** a deterministic 5-state edge sensor fusion state machine on Dual-Core FreeRTOS for false-alarm rejection and autonomous hazard mitigation.
3. **To establish** a resilient dual-path communication pipeline combining encrypted WSS MQTT (Azure Mosquitto, Node-RED, InfluxDB v2, Netlify) with a 433 MHz LoRa fallback and centralized Telegram fleet alerting.
4. **To validate** end-to-end alert latency ($< 5\text{ s}$), sensor fusion accuracy, and Wi-Fi-outage failover reliability under simulated chemical leak, fire, and sensor-fault scenarios.

---

### Section 3: NOVELTY & INVENTIVENESS
*(Target: ~95 words + compact 5-State Sensor Fusion Table)*

* **Deterministic 5-State Multi-Sensor Fusion & Glitch Immunity:** Cross-verifies IR flame, temperature (including rapid heat spike $\Delta T \ge 2.5^\circ\text{C/s}$), and TVOC to reject optical false alarms (`State 4`) and automatically cut OFF exhaust airflow during confirmed fire (`State 3`) to prevent feeding oxygen.
* **Dual-Core Fail-Safe & Multi-Rail Custom PCB:** Isolates real-time safety ISR/actuation (`Core 1`) from Wi-Fi/MQTT tasks (`Core 0`), backed by custom `82×142 mm` & `40×68 mm` PCBs with Star-Ground and isolated `AMS1117-3.3V` RF rails to eliminate brownouts.
* **433 MHz LoRa Outage Failover + Centralized Fleet Bot:** Automatically reroutes emergency packets via LoRa when lab Wi-Fi drops; a single Node-RED Telegram Hub (`esp32_fleet`) eliminates polling conflicts and reclaims ~50–70 KB RAM per node.
* **24 GHz mmWave Micro-Motion Sensing & OTA Safety Interlock:** `HLK-LD2410C` radar detects motionless/fainted occupants (`stationary` + distance), while an HTTP `403` interlock blocks OTA reboots during active hazards.

#### Compact 5-State Edge Sensor Fusion Table *(Embed directly below bullets in Section 3)*

| State | Fusion Trigger Condition | Fan | Sprinkler | Buzzer & ARGB LED |
| :--- | :--- | :---: | :---: | :--- |
| **0: Normal** | `TVOC ≤ 500 ppb` & `Flame = 0` | OFF | OFF | OFF / **Solid Green** |
| **1: Warning** | `500 < TVOC ≤ 1500 ppb` & `Flame = 0` | **ON** | OFF | Beep 2×/2s / **Yellow** |
| **2: Critical** | `TVOC > 1500 ppb` & `Flame = 0` | **ON** | OFF | Beep 2×/1s / **Flash Yellow** |
| **3: Fire** | `Flame = 1` & (`T ≥ 45°C` \| `TVOC ≥ 500` \| `ΔT ≥ 2.5°C/s`) | **OFF** | **ON** | Continuous / **Flash Red** |
| **4: Glitch** | `Flame = 1` & `T < 45°C` & `TVOC < 500 ppb` | OFF | OFF | OFF / **Solid Blue** |

---

### Section 4: PRODUCT FEATURES
*(Target: ~80 words — format as a clean 2×2 icon grid in top-right `12.73 cm` column)*

* **Multi-Modal Environmental & Occupancy Sensing**  
  Continuous 1 Hz acquisition of Temperature, Humidity & Pressure (`BME280`), TVOC & eCO2 (`SGP30` with persisted baseline), interrupt-driven IR Flame detection, and 24 GHz mmWave Radar (`none` / `moving` / `stationary` + live distance).
* **Autonomous Local Mitigation & Ergonomic Alerts**  
  Instant edge-triggered exhaust ventilation, ultrasonic mist fire-suppression simulator, active siren, WS2812B ARGB status lighting, and 1.3" SH1106 OLED live readout (matching **77.6%** student preference for audio-visual alarms).
* **Zero-Config Fleet Management & Remote Alerts**  
  Embedded 3-tab LittleFS Captive Portal (`Dashboard`, `IoT & Alerts`, `System Update`), GitHub OTA updates, Report-by-Exception Telegram & FCM alerts, LWT offline warnings, and interactive commands (`/nodes`, `/status`, `/sensors`, `/health`, `/ota`).
* **Real-Time Decoupled Cloud Dashboard**  
  Zero-install Netlify web dashboard featuring multi-room tabs, Guest & Clerk Admin RBAC, live WebSocket SVG gauges (1 Hz emergency burst / 3-min normal averaging), 3-sensor comparison charts, and multi-sheet Excel (`.xlsx`) audit exports.

---

### Section 5: PRODUCT ARCHITECTURE
*(Visual Hero Section — allocate `~9–10 cm` height in the `12.73 cm` Right Column)*

Use a clean, color-coded **4-Layer End-to-End Architecture Diagram** (export an updated version of `docs/Diagram/Block Diagram.drawio` at 300 DPI SVG/PNG, or recreate cleanly in PowerPoint/draw.io using the exact flow below):

```mermaid
flowchart LR
    subgraph L1["1. EDGE MAIN NODE (ESP32-S3-N16R8 | Custom 82x142mm PCB)"]
        S["Sensors (1 Hz / ISR)<br/>BME280 · SGP30<br/>IR Flame · LD2410C Radar"]
        C1["Core 1: FreeRTOS<br/>5-State Sensor Fusion<br/>(Fail-Safe Edge Logic)"]
        A["Local Actuators & UI<br/>Exhaust Fan · Atomizer<br/>Buzzer · WS2812B · OLED"]
        S --> C1 --> A
    end

    subgraph L2["2. DUAL-PATH TRANSPORT"]
        W["Primary: Lab Wi-Fi<br/>WSS MQTT (TLS 443)<br/>1 Hz Burst / 3-Min Avg"]
        GW["Fallback: 433 MHz LoRa<br/>SX1278 -> XIAO ESP32C3<br/>(Custom 40x68mm PCB)"]
    end

    subgraph L3["3. AZURE CLOUD STACK (Docker + Cloudflare Tunnel)"]
        MQ["Eclipse Mosquitto 2.0<br/>(esp32_fleet ACL)"]
        NR["Node-RED 4.0<br/>RBE Alerting · REST/WSS<br/>Fleet Telegram Hub"]
        DB["InfluxDB v2.7<br/>Time-Series History<br/>(10s Rate-Limited)"]
        MQ --> NR --> DB
    end

    subgraph L4["4. USERS & OPERATIONS"]
        UI["Netlify Web Dashboard<br/>SVG Gauges · Charts<br/>Excel Export · Clerk Auth"]
        TG["Centralized Telegram Bot<br/>& Browser Push (FCM)<br/>/nodes /status /ota"]
    end

    C1 -->|"Normal / Wi-Fi OK"| W --> MQ
    C1 -.->|"Wi-Fi Outage"| GW --> MQ
    NR --> UI
    NR --> TG
```

**Short Architecture Caption (1–2 lines beneath diagram):**  
*Dual-core edge processing decouples safety actuation (`Core 1`) from cloud telemetry (`Core 0`), backed by 433 MHz LoRa failover, Cloudflare Zero Trust-protected Azure microservices, and a real-time Netlify dashboard.*

> **Optional Compact Visual Inset Strip beside/below the Diagram:**  
> Include 2 small, sharp labeled thumbnails (`~3.8 cm` wide each): (a) **Custom Main + Gateway PCB / Assembled Prototype Photo** and (b) **Live Netlify Web Dashboard Screenshot** showing gauges + active safety banner.

---

### Section 6: POTENTIAL OF COMMERCIALIZATION
*(Target: ~70 words — data-backed business case using your actual verified BOM + survey)*

* **High Cost-Performance Advantage:** Actual complete prototype cost (including custom PCBs, enclosures, antennas, and power supply) is **RM 301.66** (`RM 223.27` Main Node + `RM 78.39` shared LoRa Gateway), delivering multi-hazard edge safety at **< 10%** of commercial lab BMS systems (RM 3,000 to RM 15,000+).
* **Validated Market Price Fit:** In our survey, **84.8%** of staff cited an acceptable commercial price **under RM 1,000** (47.8% at RM 500 to RM 1,000; 37.0% under RM 500), creating strong institutional pricing headroom, backed by **88.1%** student adoption support.
* **Target Markets:** University & TVET teaching laboratories, school STEM labs, SME chemical/electronics R&D facilities, and pharmaceutical storage rooms.
* **Scalable Multi-Room Economics:** Because one `RM 78.39` LoRa gateway serves an entire floor/wing, each additional laboratory room costs only **RM 223.27** (`esp32_fleet` + `+ Add Room`), supporting both **standalone** (**60.9%**) and **retrofit relay** (**30.4%**) deployment under a Hardware + Institutional Cloud SaaS model.

#### Verified Actual Hardware BOM Breakdown (Complete Dual-Node Prototype)
* **Main Node (`ESP32-S3-N16R8`, 21 items):** **RM 223.27** (MCU RM 29.98, BME280 RM 30.56, SGP30 RM 28.83, HLK-LD2410C Radar RM 21.52, LoRa SX1278 RM 18.02, 12V DC Adapter RM 13.65, 2× 5V DC Fans RM 12.32, ABS Enclosure RM 11.90, 1.3" OLED RM 9.05, Custom PCB RM 7.70, Capacitors RM 7.00, Misting Module RM 6.74, Toggle Switch RM 4.90, LM2596S RM 3.99, 2-Ch Relay RM 3.99, Antenna RM 3.47, Active Buzzer RM 2.50, WS2812B LED RM 2.32, Hardware/Headers/Standoffs RM 2.00, IR Flame RM 1.67, AMS1117 RM 1.16)
* **Backup Gateway Node (`Seeed Studio XIAO ESP32C3`, 9 items):** **RM 78.39** (XIAO ESP32C3 RM 39.95, LoRa SX1278 RM 18.02, ABS Enclosure RM 4.90, Antenna RM 3.47, Capacitors RM 3.40, Custom PCB RM 3.40, Tantalum Capacitor RM 3.09, AMS1117 RM 1.16, Hardware/Standoffs RM 1.00)
* **Total Complete Dual-Node Prototype:** **RM 301.66**

> **INOTEK Booth Pro Tip:** Place a small **`2.2 × 2.2 cm` QR Code** at the bottom-right corner of Section 6 labeled **"Scan for Live Dashboard Demo"** pointing to your Netlify Guest Dashboard URL so judges can view live telemetry directly on their phones!

---

### Section 7: REFERENCES
*(Target: 5 authentic, verified IEEE-format references — set at `8.5–9.5 pt`)*

1. H. Qin, C. Jin, T. Zhou, and W. Zhou, "A LoRa-Based Multi-Node System for Laboratory Safety Monitoring and Intelligent Early-Warning: Towards Multi-Source Sensing and Heterogeneous Networks," *Sensors*, vol. 25, no. 21, Art. no. 6516, 2025, doi: 10.3390/s25216516.
2. Y. C. See and E. X. Ho, "IoT-Based Fire Safety System Using MQTT Communication Protocol," *Int. J. Integr. Eng.*, vol. 12, no. 6, pp. 207–215, 2020.
3. OASIS, *MQTT Version 3.1.1*, OASIS Standard / ISO/IEC 20922:2016, 2014.
4. Department of Occupational Safety and Health (DOSH) Malaysia, *Occupational Safety and Health (Use and Standards of Exposure of Chemicals Hazardous to Health) Regulations 2000 (USECHH)*, Ministry of Human Resources Malaysia, 2000.
5. Espressif Systems, *ESP32-S3 Series Datasheet*, Espressif Systems (Shanghai) Co., Ltd., 2024.

---

## 5. Generated Files & Production Checklist Before Printing A3

### Generated Poster Deliverables
* **Editable A3 PowerPoint Draft:** [`docs/Poster/IDP_INOTEK_Poster_A3_Draft.pptx`](./IDP_INOTEK_Poster_A3_Draft.pptx) — built directly from the official INOTEK 2025 template (`26.67 × 35.56 cm`), with all 7 sections, editable author/contact/semester placeholders, native 5-state fusion table, embedded 4-layer architecture diagram, live dashboard preview (`https://iotdashboard.ikmaliman.my`), QR code, and a dedicated `11.4 × 4.2 cm` bottom-left placeholder frame reserved for your finished product photo.
* **High-DPI Poster Assets (`docs/Poster/assets/`):**
  * `product_architecture.png` (`2400 × 1120 px`) — 4-layer end-to-end architecture diagram
  * `live_dashboard_preview.png` (`1920 × 860 px`) — clean capture of `https://iotdashboard.ikmaliman.my`
  * `qr_iotdashboard.png` (`500 × 500 px`) — scannable live dashboard QR code

### Final Checklist Before Printing
- [ ] **Fill In Team & Header Info:** Let teammates replace `Name 1, Name 2, Name 3, Name 4`, `xxx@utem.edu.my`, `2025`, and `IDP (Sem 2 2024-2025)` directly in `IDP_INOTEK_Poster_A3_Draft.pptx`.
- [ ] **Insert Finished Product Photo:** Delete the dashed `[ INSERT FINISHED PRODUCT / PROTOTYPE PHOTO HERE ]` box at bottom-left (`11.4 × 4.2 cm`) and drop in photo(s) of the assembled prototype / custom PCBs / diorama.
- [ ] **Verify Print Legibility in PowerPoint:** Open `IDP_INOTEK_Poster_A3_Draft.pptx` in Microsoft PowerPoint, export to **PDF (High Quality Print)**, and inspect at **100% zoom** before sending to A3 printing.
