<!-- METADATA
TITLE: IoT-BASED SMART LABORATORY SAFETY MONITORING SYSTEM
COURSE: BERN3863 INTEGRATED DESIGN PROJECT (IDP)
PROGRAMME: Bachelor of Computer Engineering Technology (Computer Systems) with Honours (BERR)
FACULTY: Fakulti Teknologi dan Kejuruteraan Elektronik dan Komputer (FTKEK)
UNIVERSITY: Universiti Teknikal Malaysia Melaka (UTeM)
SESSION: 2026/2027 - Semester 1
SUPERVISOR: Profesor Madya Ir. Dr. Fauziyah binti Salehuddin
SUBMISSION_DATE: 30 December 2026
-->

# ABSTRACT

University laboratories regularly handle flammable chemicals, volatile solvents, and electrical instruments. Many teaching laboratories still depend on manual staff checks and local smoke alarms that only sound inside the room. When a gas leak or fire occurs after working hours, nobody hears the local alarm, and a single faulty sensor can easily cause a false evacuation.

This project designs, builds, and evaluates an IoT-based Smart Laboratory Safety Monitoring System using two custom two-layer FR-4 printed circuit boards (Main Node and Gateway Node) and an open-source cloud dashboard. The Main Node pairs an ESP32-S3-N16R8 controller with a BME280 climate sensor, SGP30 air quality sensor, HLK-LD2410C 24 GHz mmWave radar, and infrared flame sensor. Dual-core FreeRTOS firmware runs five-state sensor fusion directly on Core 1 to control local exhaust fans, ultrasonic mist suppression, RGB LEDs, OLED status, and a buzzer without waiting for internet access. Core 0 handles encrypted WebSocket MQTT telemetry to a Docker-hosted Azure backend (Mosquitto, Node-RED, InfluxDB v2, Cloudflare Tunnel) feeding Telegram, browser push alerts, and a Netlify dashboard, with automatic 433 MHz LoRa fallback to a XIAO ESP32C3 gateway.

A campus survey (113 respondents) confirmed strong demand, with 84.8% of staff citing unattended hazard detection issues and Wi-Fi outage concerns. Bench testing verified stable power rails (~12 V, ~5.10 V, and ~3.30 V isolated rail) and accurate five-state responses, including blocking isolated optical flame glitches in State 4. Measured delays reached 0 s for local actuators, 0.5 s over Wi-Fi, and 1.0 s over LoRa backup (-71 dBm), beating the 5.0 s target at a total hardware cost of RM 301.66 (13.81% under budget).

---

# CHAPTER 1: PROJECT INTRODUCTION

## 1.1 Background of Study

University engineering and science laboratories are busy workspaces where students and staff handle chemicals, soldering irons, heating equipment, and electrical test benches every day. Because flammable vapors, high heat, and live circuits exist in the same enclosed room, a small gas leak or electrical spark can quickly grow into a dangerous fire or health hazard if nobody catches it early.

In most campus laboratories, safety checks still rely on physical visits by laboratory assistants and basic wall-mounted smoke alarms. While this works during active lab classes, rooms are often left empty during lunch breaks, nights, weekends, and semester breaks. A regular smoke buzzer only sounds inside the room, so staff outside the building have no way of knowing something went wrong.

Internet of Things (IoT) technology provides a practical, affordable way to monitor laboratory spaces around the clock [11]. By pairing low-cost microcontrollers with digital gas, temperature, humidity, flame, and human presence sensors, a room can be checked live from any phone or computer [1], [2], [3].

Still, many basic student or commercial IoT monitors have three common problems. First, using only one sensor often leads to false alarms caused by bright light, dust, or sensor glitches. Second, most simple IoT devices depend completely on campus Wi-Fi, so alerts stop working the moment the router fails. Third, camera-based people counters raise privacy concerns for students and staff [9].

This Integrated Design Project (IDP) builds a practical Smart Laboratory Safety Monitoring System to solve these issues. It combines multi-sensor checking on an ESP32-S3 board, automatic local safety actuators, a 433 MHz LoRa backup gateway, privacy-friendly radar presence sensing, and a live cloud dashboard with instant Telegram and browser alerts.

## 1.2 Problem Statement

Laboratories face safety risks such as gas leaks and fire incidents, which may happen undetected without continuous monitoring, potentially leading to accidents, equipment damage, and health risks. Other than that, conventional monitoring practices that rely on manual inspections may result in delayed hazard detection and response, particularly when laboratory assistants are not present.

Furthermore, the lack of remote monitoring and automated safety responses may cause limitation of the ability to respond promptly to hazardous situations. Finally, uncontrolled temperature and humidity levels may affect laboratory conditions if they are not monitored and controlled promptly. The absence of automated environmental control may lead to delays in maintaining suitable laboratory conditions.

These concerns were also confirmed by the university survey carried out for this project with 46 academic and technical staff. In that survey, 84.8% of staff said they face difficulties detecting unsafe conditions when laboratories are empty, 84.8% worried that campus Wi-Fi outages could stop wireless alerts, and 60.9% were concerned about sensor accuracy and false alarms.

Based on these issues, a reliable and affordable monitoring system is needed to detect gas leaks, fire, human presence, temperature, and humidity in real time, trigger local safety devices automatically, and still deliver remote alerts even when Wi-Fi fails.

## 1.3 Project Aim and Objectives

The main aim of this project is to design, develop, and test an affordable IoT-based Smart Laboratory Safety Monitoring System that provides real-time environmental monitoring, automatic local safety actions, and reliable remote hazard alerts.

To achieve this aim, three specific objectives were set:

1. To design and develop an IoT-based smart laboratory safety monitoring system that detects gas leaks, fire incidents, and human presence while monitoring temperature and humidity in real time.
2. To implement IoT-based remote hazard notifications and automated safety responses to improve hazard awareness and reduce response delays, including automatic ventilation fan activation when temperature or humidity exceeds predefined thresholds.
3. To evaluate the performance and reliability of the developed system in terms of hazard detection accuracy, response time, and system operation under different laboratory conditions.

## 1.4 Project Scope

Setting clear boundaries keeps the hardware build, firmware code, cloud setup, and lab testing realistic within one semester.

### 1.4.1 In-Scope Deliverables

This project covers five main parts:

- Hardware and Custom PCBs: Designing, soldering, and assembling two custom two-layer FR-4 PCBs via JLCPCB: the Main Node (81.30 mm x 132 mm) with ESP32-S3-N16R8, BME280, SGP30, HLK-LD2410C radar, IR flame sensor, SH1106 OLED, WS2812B LED, active buzzer, 2-channel 5 V relay, two 5 V exhaust fans, ultrasonic atomizer, and LoRa SX1278, plus the Gateway Node (40 mm x 68 mm) with Seeed Studio XIAO ESP32C3 and LoRa SX1278.
- Dual-Core Embedded Firmware: Writing C++ FreeRTOS firmware with instant flame interrupt handling, five-state sensor fusion logic, an onboard three-tab LittleFS settings webpage, and GitHub Over-The-Air (OTA) updates locked during emergencies.
- Dual-Path Wireless Communication: Sending live JSON telemetry over encrypted WebSocket MQTT (`WSS`) on Wi-Fi, with automatic 433 MHz LoRa fallback to the Gateway Node if Wi-Fi disconnects.
- Cloud Backend and Web Dashboard: Running Docker containers (Eclipse Mosquitto, Node-RED, InfluxDB v2, and Cloudflare Tunnel) on a Microsoft Azure virtual machine, connected to a shared Telegram Bot, Firebase Cloud Messaging (FCM) browser push alerts, and a Netlify web dashboard with Clerk admin login and Excel export.
- System Testing: Testing regulated power rails, individual sensors, all five safety states, cloud resource load, Telegram/FCM notifications, and Wi-Fi-off LoRa failover under controlled bench conditions.

### 1.4.2 Project Limitations

To keep testing safe and honest, the prototype has four practical limits:

- Academic Prototype Only: This unit is built for engineering demonstration and testing, not certified to commercial fire alarm standards such as Underwriters Laboratories UL 217 or European standard EN 54. It works alongside existing campus fire alarms rather than replacing them.
- Safe Mist Simulation: Fire suppression is demonstrated safely using a 5 V ultrasonic water mist atomizer and small 5 V fans inside a desktop model instead of pressurized ceiling sprinklers or AC motors.
- General VOC Sensing: The SGP30 detects general Total Volatile Organic Compounds (TVOC) and equivalent carbon dioxide (eCO2) trends rather than naming specific gases like carbon monoxide or chlorine individually.
- One-Way LoRa Backup: The 433 MHz LoRa backup focuses on sending compact emergency data (under 255 bytes) from the Main Node to the Gateway Node during Wi-Fi loss; software updates and admin commands run over regular Wi-Fi.

## 1.5 Project Requirements and Verification Criteria

To guide both hardware construction and final laboratory validation, clear functional requirements, non-functional requirements, and verification criteria were established before prototyping:

- Functional Requirements: The Main Node must continuously read all connected sensors (temperature, humidity, air quality, radar occupancy, and flame), classify the laboratory into the correct safety state, update local visual and audio indicators, and control the exhaust fans and misting actuator automatically. When Wi-Fi is available, it must publish structured MQTT telemetry to the cloud backend for database logging, live dashboard updates, and hazard notifications; when Wi-Fi is unavailable, it must route emergency alerts through the 433 MHz LoRa gateway.
- Non-Functional Requirements: The system must maintain stable 24/7 operation on safe low-voltage DC power with electrical protection, show clear and easy-to-read status indicators, keep firmware modular and maintainable, protect Wi-Fi and MQTT credentials securely, and ensure that local alarms and actuators continue working immediately even if internet or cloud connectivity fails.
- Verification Criteria: During controlled bench testing, every sensor must return plausible physical responses, every safety state (States 0 to 4) must be triggered reliably, local actuator outputs must strictly match the state matrix, MQTT payloads must follow a consistent JSON schema, the web dashboard and alerts must reflect real-time state changes, and automatic LoRa fallback must be demonstrated when primary Wi-Fi is deliberately turned off.

## 1.6 Significance of the Project

This system brings clear benefits to university laboratory staff, students, and facility managers.

For laboratory assistants and lecturers, continuous monitoring removes blind spots after working hours. Instant Telegram and browser alerts include live temperature, humidity, gas level, flame status, and radar occupancy distance so staff immediately know how serious a problem is before walking into the room.

For students working inside the lab, local warning lights, OLED messages, buzzer beeps, and automatic exhaust fans act right away to reduce fume exposure. Because the system uses radar instead of cameras, students and staff keep full personal privacy.

For universities managing tight budgets, the total build cost of RM 301.66 and RM 0/month cloud hosting prove that strong multi-sensor safety monitoring with radio backup does not require expensive commercial systems.

## 1.7 Report Organisation

This report is arranged into seven chapters followed by references and appendices. Chapter 1 introduces the background, problem statement, aim, objectives, scope, system requirements, and significance of the project.

Chapter 2 reviews sensor principles, IoT communication protocols, and six recent journal papers, then compares them in a table to highlight the project gap.

Chapter 3 explains the seven-stage project procedure, market survey results, system architecture, hardware selection, power and circuit calculations, custom PCB assembly, dual-core firmware logic, cloud services, and modern engineering tools used.

Chapter 4 presents all test results, including power rail measurements, sensor checks, five-state hardware and dashboard tests, Azure server usage, Telegram and browser alerts, LoRa fallback proof, response time benchmarks, and troubleshooting fixes.

Chapter 5 covers health and safety practices, social and cultural considerations, a prior-art patent search, open-source copyright and legal compliance, and environmental impact and engineering standards.

Chapter 6 explains the team structure and role division, planned versus actual Gantt schedule, full Bill of Materials, budget tracking, and running cost estimates.

Chapter 7 concludes the project, checks all three objectives, notes key limitations, and suggests future improvements based on current technology trends.

---

# CHAPTER 2: LITERATURE REVIEW

## 2.1 Laboratory Hazards and Sensing Principles

To build a dependable safety monitor, it helps to understand how each sensor works and why combining multiple sensors gives better results than relying on just one.

### 2.1.1 Climate Sensing (Temperature, Humidity, and Pressure)

Room temperature and humidity directly affect both chemical safety and lab equipment. High temperatures speed up solvent evaporation, which builds up fumes faster, while high humidity can fog lenses or cause moisture issues on circuit boards. Digital sensors like the Bosch BME280 measure temperature, relative humidity, and air pressure cleanly over an I2C bus with factory calibration [13]. Unlike older analog sensors or slow single-wire DHT modules, the BME280 resists electrical noise better and responds quickly to sudden heat changes.

### 2.1.2 Air Quality Sensing and Humidity Compensation

Many laboratory chemicals such as alcohol, acetone, and cleaning solvents release volatile organic compounds (VOCs) into the air. Metal-oxide (MOX) gas sensors detect these vapors when gas molecules react with a heated sensing layer and change its electrical resistance. Cheap analog MQ-series sensors draw high heater current and drift noticeably between units. In contrast, the digital Sensirion SGP30 handles signal processing on-chip and outputs calibrated TVOC (parts per billion, ppb) and eCO2 (parts per million, ppm) values directly over I2C [14].

Because moisture in the air can slightly shift MOX gas readings, the SGP30 allows live humidity compensation. By feeding absolute humidity calculated from the BME280 temperature and relative humidity into the SGP30 using the Sensirion Magnus formula, the sensor stays much more stable across changing room weather [14].

### 2.1.3 Millimeter-Wave Radar Occupancy Sensing

During a chemical leak or fire, knowing whether someone is still inside the room helps responders act faster. Standard Passive Infrared (PIR) motion sensors only trigger when a person walks across the sensor view. If someone sits still at a workbench or faints from toxic fumes, a PIR sensor quickly reports the room as empty.

A 24 GHz millimeter-wave (mmWave) radar sensor like the HLK-LD2410C works differently. It sends low-power radio waves and detects tiny reflections from both walking movement and small chest movements while breathing [15]. This lets the system classify occupancy cleanly as empty (`none`), `moving`, or `stationary` along with exact target distance in centimeters, all without taking any photos or video [2], [9].

### 2.1.4 Optical Infrared Flame Detection

Open flames emit strong near-infrared light between 760 nm and 1100 nm. Low-cost IR flame modules react within milliseconds when they see this light, and earlier IoT fire projects have connected them straight to buzzers or sprinklers [7], [8]. However, an IR flame sensor alone can easily be tricked by bright sunlight, bench lamps, or a loose wire. Cross-checking the flame signal with temperature and gas readings is the standard engineering way to prevent false evacuations [6], [10], [18].

## 2.2 IoT Protocols and Cloud Architecture

A reliable laboratory safety system needs smooth messaging for daily logging and a solid backup path for emergencies.

### 2.2.1 MQTT and WebSocket Communication

MQTT (ISO/IEC 20922, the international standard for MQTT) is a lightweight publish/subscribe protocol designed for small IoT boards [12]. Instead of sending large HTTP requests every second, a microcontroller publishes short JSON payloads to named topics on a central broker, and cloud services subscribe to those topics [3]. MQTT also supports a Last Will and Testament (LWT) feature, which automatically flags a board as offline if it loses power or disconnects unexpectedly.

Campus Wi-Fi networks often block standard MQTT TCP ports (1883 or 8883). Wrapping MQTT inside Secure WebSockets (`WSS`) on standard HTTPS port 443 allows encrypted messages to pass cleanly through university firewalls while staying compatible with secure tunnel services [2], [3].

### 2.2.2 LoRa Sub-GHz Radio Fallback

Wi-Fi works great for dashboards and remote updates, but it stops completely if the campus router trips or loses internet. LoRa (Long Range) radio operates in license-exempt sub-GHz bands such as 433 MHz using spread-spectrum modulation that passes through walls well at low power [4], [5], [9]. Although each LoRa packet is limited to 255 bytes, a short JSON hazard message fits easily in one frame. Using Wi-Fi as the main link and 433 MHz LoRa as an automatic backup gives the best of both worlds [4], [9].

### 2.2.3 Cloud Middleware and Time-Series Storage

Separating the cloud into small services keeps the system easy to maintain [3]. Node-RED connects directly to the MQTT broker to filter repeated alerts using Report-by-Exception (RBE) logic, send Telegram and browser push alerts, and serve API endpoints. InfluxDB v2 is a time-series database built specifically for timestamped sensor readings, making 24-hour and 30-day history queries fast without bloating disk storage [3].

## 2.3 Related Prior Works

Six recent peer-reviewed papers published between 2021 and 2026 were reviewed to see how other researchers built indoor and laboratory safety systems and what gaps remained.

### 2.3.1 Multi-Sensor Indoor Safety Framework (Naing et al., 2026)

Naing et al. [2] built a low-cost, camera-free indoor safety framework using ESP32 and Arduino sensor nodes connected to a Raspberry Pi gateway to measure CO2, temperature, humidity, VOC gas-resistance trends, and vibration. Using edge-side processing on the gateway, measurements were synchronized, logged, and displayed locally instead of depending only on a remote cloud server.

In controlled room experiments, CO2 concentration climbed clearly from 395.47 ppm in an empty room with the door open to 1,083.16 ppm when one person occupied the room with the door closed. The authors also tested MQTT across different Quality of Service (QoS) settings and network setups, confirming zero observed message loss or duplication and identifying MQTT QoS 1 as a practical balance between latency and delivery assurance [2].

Although this work demonstrates strong multi-sensor integration and privacy-friendly indoor awareness, it was evaluated as a small indoor proof-of-concept focused on environmental awareness and vibration rather than a complete laboratory fire-response system. It had no flame sensor, no automatic exhaust fans or suppression actuators, and no LoRa backup if Wi-Fi dropped.

### 2.3.2 MQTT and Node-RED Gas Monitoring (Medina-Perez et al., 2021)

Medina-Perez et al. [3] built an IoT radon gas monitoring architecture using MQTT and Node-RED to track continuous changes in indoor air quality. In their case study, a professional Radon Scout instrument fed serial measurements into a Raspberry Pi 3 running a Python MQTT client, which published data to a Mosquitto broker. Node-RED subscribed to the broker topics, organized incoming messages, stored them into a MySQL database, and served a real-time web application [3].

Their study shows clearly how MQTT publish/subscribe messaging paired with flow-based Node-RED processing decouples sensing devices from databases and user interfaces, making multi-node expansion much simpler while reducing processing overhead on edge hardware.

However, their design monitored only a single gas (radon) using a specialized commercial instrument, without flame detection, human presence sensing, automatic local actuators, or radio fallback. Because overall alert delivery still depended on continuous network, broker, and server uptime, their architecture reinforces the need for standalone local alarms when remote services go offline.

### 2.3.3 LoRaWAN Fire Surveillance System (Safi et al., 2022)

Safi et al. [4] created a fault-tolerant smart building fire surveillance system using Wi-Fi LoRa 32 boards equipped with smoke, Liquefied Petroleum Gas (LPG), propane, methane, hydrogen, alcohol, temperature, and humidity sensors over Long Range Wide Area Network (LoRaWAN). Field experiments evaluated signal strength (RSSI), response time, and network delay across open-area distances up to 600 m and multiple indoor building floors with varying sensor heights and payload sizes [4].

Their findings confirm that sub-GHz LoRa radio travels reliably through building structures where standard Wi-Fi struggles, while also showing that latency depends on distance, payload size, and room layout.

Still, point-to-point LoRa radio and a full managed LoRaWAN stack are not identical implementations, and wireless transmission alone does not guarantee remote mobile alert delivery unless the receiving gateway, power supply, and internet connection stay active. Furthermore, their build lacked automatic local fire-versus-gas fan interlocks, non-imaging human presence sensing, and modern multi-room web analytics, underlining why controlled Wi-Fi-off testing is essential for this project.

### 2.3.4 Edge Computing Fire and Gas Alert System (Maltezos et al., 2022)

Maltezos et al. [6] developed the SB112 smart building fire and gas leakage alert system using ESP32 sensor nodes and a Raspberry Pi 4 edge gateway running a Distributed Edge Computing IoT platform. Each node combined an SHTC3 temperature and humidity sensor, IR flame sensor, MQ-9B carbon monoxide sensor, MQ-2 smoke sensor, MQ-6 LPG sensor, and MQ-4 Compressed Natural Gas (CNG) sensor with rule-based edge alerts linked to Next Generation 112 (NG112) emergency calling [6].

During a controlled burning-paper test, smoke reached 1,560 ppm and carbon monoxide reached 56 ppm, crossing the detection thresholds and generating an automatic NG112 alert message. Local edge latency averaged 32 ms (ranging from 6 ms minimum to 113 ms maximum), confirming the major speed benefit of running hazard classification directly at the edge rather than waiting on remote cloud servers [6].

While this study strongly supports local edge processing for immediate warning, its Raspberry Pi edge middleware and public-safety telecom integration are too complex and costly for standard university teaching laboratories. Its use of multiple gas-specific MQ sensors also differs from a general VOC trend sensor such as the SGP30, confirming that each laboratory prototype must be validated under its own sensor suite and test conditions.

### 2.3.5 LoRa Multi-Node Laboratory Safety System (Qin et al., 2025)

Qin et al. [9] focused directly on university laboratories using a LoRa star network combined with Wi-Fi and Narrowband Internet of Things (NB-IoT). Their nodes measured temperature, humidity, flame, alcohol, and CO, paired with a Raspberry Pi facial recognition module (95.2% accuracy) and an OpenMV camera for visual flame checking. Field tests achieved 0.8 km indoor LoRa coverage with emergency actuation delays between 0.3 s and 5.5 s.

This study is the closest published match to a smart laboratory system. However, mounting cameras inside a lab creates privacy concerns, adds hardware cost and power draw, and relies on commercial vendor clouds (Alibaba Cloud and Gizwits) instead of open-source self-hosted tools.

### 2.3.6 Industrial LoRaWAN Safety Monitoring (Tamang et al., 2022)

Tamang et al. [5] studied low-latency LoRaWAN gas monitoring in high-risk industrial factories. Their work pointed out a key networking rule: routine background data can be sent slowly, whereas sudden hazard alerts must jump ahead immediately without clogging the wireless channel.

This idea directly inspired the dual-mode publishing approach used in this project, which logs normal data every 3 minutes but switches immediately to 1 Hz burst mode during emergencies.

## 2.4 Comparative Analysis

Looking across all six studies highlights a clear gap for university laboratories. Wi-Fi and Node-RED systems often lack offline radio backup and automatic actuators [2], [3]. LoRa-only projects rarely include local fire-versus-gas interlocks or full web analytics [4], [5]. Meanwhile, camera-based or Raspberry Pi edge systems cost more, use heavier hardware, or raise privacy issues [6], [9].

Table 2.1 compares the six reviewed works directly against this project across controllers, sensors, automatic responses, backup links, and key limitations.

Table 2.1: Literature review comparison

| Study (Year) | Controller & Comms | Sensors Used | Local Auto-Actuation | Offline Fallback | Cloud / User Interface | Key Limitation / Gap Addressed |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Naing et al. (2026) [2] | ESP32/Arduino + Raspberry Pi; Wi-Fi MQTT | CO2, Temp, Humidity, VOC trend, Vibration | No (monitoring only) | No (Wi-Fi dependent) | Local dashboard & CSV logs | No flame detection, no local actuators, no radio fallback |
| Medina-Perez et al. (2021) [3] | IoT node; Wi-Fi MQTT | Radon gas only | No | No (IP network only) | Node-RED, DB & web map | Single gas only, no fault checking, no local actuators |
| Safi et al. (2022) [4] | Wi-Fi LoRa 32; LoRaWAN (up to 600 m) | Smoke, LPG, Combustible gas, Temp, Humidity | No local actuator logic | Yes (LoRaWAN primary) | Central LoRaWAN server | No fire vs. gas fan interlock, no presence radar, basic UI |
| Maltezos et al. (2022) [6] | ESP32 + Raspberry Pi 4 edge gateway; IP / NG112 | SHTC3, Flame, MQ-9B CO, MQ-2 Smoke, MQ-6 LPG, MQ-4 CNG | No physical mitigation | No LoRa fallback | Edge platform & NG112 call | Heavy hardware and telecom setup too costly for campus labs |
| Qin et al. (2025) [9] | Multi-node + Raspberry Pi + OpenMV; LoRa/Wi-Fi/NB-IoT | Temp, Humidity, Flame, Alcohol, CO, Cameras | Yes (0.3 to 5.5 s latency) | Yes (LoRa star network) | Alibaba Cloud Web & Gizwits App | Camera privacy concerns, higher build cost, vendor cloud lock-in |
| Tamang et al. (2022) [5] | Wearable node; LoRaWAN (Scheduled DCP) | Electrochemical & catalytic gas | No (wearable alert) | Yes (LoRaWAN) | Central industrial controller | Wearable gas link only, no room actuators or web analytics |
| **Proposed System (This Project)** | **ESP32-S3 + XIAO ESP32C3; Wi-Fi WSS MQTT + 433 MHz LoRa** | **BME280, SGP30, HLK-LD2410C Radar, IR Flame** | **Yes (0 s edge C++ rules; 5 states)** | **Yes (Auto 433 MHz LoRa Gateway, 1.0 s)** | **Azure Docker, Node-RED, InfluxDB, Netlify, Telegram, FCM** | **Low cost (RM 301.66), privacy-safe radar, glitch lock & dual PCBs** |

As seen in Table 2.1, each reviewed study addresses an important piece of safety monitoring, such as multi-sensor indoor sensing [2], MQTT and Node-RED decoupling [3], sub-GHz LoRa resilience [4], [5], or fast edge-based alerting [6], [9], yet none combine all of these capabilities into one affordable, privacy-safe laboratory build. The main engineering contribution of this project is therefore the complete integration and controlled evaluation of five-state local edge control (0 s delay), privacy-safe 24 GHz radar, automatic 433 MHz LoRa failover, open-source cloud analytics, and two custom PCBs as a supplementary laboratory safety prototype for RM 301.66.

## 2.5 Chapter Summary

This chapter explained the working principles of digital climate, MOX gas, mmWave radar, and IR flame sensors along with MQTT, WebSockets, and LoRa radio fallback. Reviewing six recent journal papers showed the exact gaps in existing work and shaped the hardware and software plan detailed in Chapter 3.

---

# CHAPTER 3: PROJECT METHODOLOGY

## 3.1 Project Procedure

To keep hardware building, firmware coding, cloud deployment, and testing organized across the 15-week semester, the project followed a clear seven-stage workflow. Working on hardware and cloud tracks in parallel helped catch wiring and networking problems early.

Figure 3.1 shows the project methodology procedure covering all seven stages from initial research and requirement analysis through final presentation.

![Figure 3.1: Project methodology procedure.](figures/Project%20Procedure.png)

In the first stage, Research & Requirement Analysis, the team studied existing safety monitors, ran a university survey, chose the components, and defined the five safety states. Next, Circuit Design & Schematic and Hardware Assembly & Sensor Testing covered the power tree, EasyEDA schematics, JLCPCB board fabrication, hand soldering, and individual sensor bench tests.

During Firmware & Logic Development and Cloud Backend & Frontend Development, the team wrote the dual-core ESP32 code, set up the Azure Docker services, and built the live Netlify dashboard using shared MQTT JSON formats. Finally, Integration, Testing & Validation checked every hazard state, measured alert speed, and tested Wi-Fi-off LoRa backup before finishing Documentation & Final Presentation.

## 3.2 Market Survey

Before buying components or writing code, a survey was distributed to university laboratory users to verify real pain points and budget expectations. A total of 113 people responded, made up of 67 students (59.3%) and 46 academic and technical staff (40.7%, including lecturers, laboratory assistants, and safety officers).

A bilingual laboratory assistant interview form (summarized in Appendix C) was also prepared to check manual inspection routines, after-hours notification gaps, and fan control habits. Figure 3.2 highlights six key charts from the survey data.

![Figure 3.2: Market survey results (n = 113).](figures/generated/grid_survey_findings.png)

The survey numbers clearly backed up the problem statement. Out of 46 staff, 32.6% rely only on manual walkthroughs and 6.5% have no regular monitoring system, causing 84.8% to face trouble spotting unsafe conditions when labs are empty.

When asked about concerns with wireless IoT systems, 84.8% of staff chose campus Wi-Fi outages as their biggest worry, followed by sensor accuracy and false alarms (60.9%) and setup or maintenance cost (82.6% moderate to major concern). Among the 67 students, 89.6% said automatic gas and fire detection would make them feel safer, and 88.1% supported installing the system with zero opposition. Table 3.1 links each major survey finding directly to a design feature built into this prototype.

Table 3.1: Survey findings and design decisions

| Survey Metric (Respondent Group) | Measured Result | Direct Engineering Design Decision |
| :--- | :--- | :--- |
| Unattended hazard detection issues (Staff, n = 46) | 84.8% (39 of 46) | Continuous 24/7 digital monitoring with instant Telegram and FCM alerts |
| Top desired safety features (Staff, n = 46) | 82.6% mobile alerts; 73.9% dashboard; 71.7% auto-mitigation | Shared Telegram Bot, live Netlify web dashboard, and automatic fans/mist |
| Concern over Wi-Fi outage disabling alerts (Staff, n = 46) | 84.8% (39 of 46) | 433 MHz LoRa SX1278 backup + XIAO ESP32C3 Gateway + offline local rules |
| Concern over sensor accuracy and false alarms (Staff, n = 46) | 60.9% (28 of 46) | Digital I2C sensors (BME280, SGP30), 5-state fusion, and State 4 glitch lock |
| Acceptable single-lab setup price (Staff, n = 46) | 37.0% under RM 500; 47.8% RM 500 to RM 1,000 | Low-cost dual-PCB build totaling RM 301.66 with RM 0/month cloud hosting |
| Support for smart safety monitoring (Students, n = 67) | 88.1% support; 89.6% feel safer | Privacy-safe 24 GHz mmWave radar (no cameras) and clear local warning cues |

## 3.3 System Architecture

The completed system is split into four clean layers: edge sensing and actuation, dual-path wireless communication, cloud backend services, and web/mobile alerting. Figure 3.3 shows the full system architecture.

![Figure 3.3: Overall system architecture.](../Poster/assets/product_architecture.png)

Inside the laboratory, the Main Node (ESP32-S3-N16R8) reads all four sensors and controls local safety actuators directly on Core 1. This ensures fans, misting, LEDs, and buzzers respond right away even if both campus Wi-Fi and cloud servers are down.

For data transmission, the Main Node normally sends JSON packets over encrypted WebSocket MQTT (`wss://lab-mqtt.ikmaliman.my/mqtt`) on Wi-Fi. Whenever Wi-Fi fails, Core 0 switches automatically to 433 MHz LoRa radio and transmits the emergency payload to the separate Gateway Node (Seeed Studio XIAO ESP32C3) on an independent backup network, which forwards the data to the same cloud broker.

In the cloud, a Microsoft Azure virtual machine runs Eclipse Mosquitto 2.0, Node-RED 4.0, InfluxDB v2.7, and Cloudflare Tunnel (`cloudflared`) inside Docker containers. Finally, users view live gauges and history on the Netlify dashboard (`iotdashboard.ikmaliman.my`) and receive instant alerts on Telegram and their web browser.

## 3.4 Hardware Components

Every component was selected for stable digital readings, easy replacement via pin headers, and staying within the RM 350.00 project budget. The hardware is grouped cleanly into three sets: controllers and power, input sensors, and local outputs.

### 3.4.1 Controllers, RF, and Power Modules

Figure 3.4 shows the six processing, wireless radio, and voltage regulation modules used on the Main Node and Gateway Node.

![Figure 3.4: Controllers, RF, and power modules.](figures/generated/grid_A_controllers_power.png)

The ESP32-S3-N16R8 was picked for the Main Node because its dual-core 240 MHz processor, 16 MB Flash, and 8 MB PSRAM easily run hardware logic on Core 1 and Wi-Fi, LittleFS web pages, and dual OTA slots on Core 0 [16]. For the Gateway Node, the Seeed Studio XIAO ESP32C3 was chosen over generic bare clones because it includes metal RF shielding, proper USB-C power resistors, and an external U.FL Wi-Fi antenna for reliable 24/7 operation [17]. Table 3.2 lists their main specifications.

Table 3.2: Controllers, RF, and power specifications

| Component | Key Electrical / Technical Specification | Role in System |
| :--- | :--- | :--- |
| ESP32-S3-N16R8 | Dual-core 240 MHz, 16 MB Flash, 8 MB PSRAM, Wi-Fi, 3.3 V logic | Main Node sensor polling, fusion rules, web portal, MQTT/LoRa |
| Seeed Studio XIAO ESP32C3 | 32-bit RISC-V 160 MHz, 4 MB Flash, RF shield, external U.FL Wi-Fi | Independent 24/7 LoRa-to-Cloud backup Gateway Node |
| LoRa SX1278 (Ra-02) | 433 MHz ISM band, SPI interface, 3.3 V supply, up to 120 mA TX | Peer-to-peer emergency radio link during Wi-Fi loss (2 units) |
| LM2596S Buck Converter | 4.5 to 40 V input, tuned to ~5.10 V output, 3 A max rating | Steps 12 V adapter down to the main 5 V rail |
| AMS1117-3.3V Regulator | 5 V input, ~3.30 V fixed output, 800 mA max rating (2 units) | Isolated 3.3 V power rail on both Main Node and Gateway Node |
| 12 V DC Power Adapter | ~12 V 3 A regulated wall adapter | Main DC input feeding the Main Node toggle switch |

### 3.4.2 Input Sensors

Figure 3.5 displays the four sensors mounted on the Main Node to monitor temperature, humidity, pressure, air quality, human presence, and open flames together.

![Figure 3.5: Main Node input sensors.](figures/generated/grid_B_sensors.png)

Both the BME280 and SGP30 share one clean digital I2C bus, avoiding messy analog wiring. The HLK-LD2410C radar uses a dedicated hardware UART port at 256,000 baud to track moving and stationary people without cameras, while the IR flame module connects to a hardware interrupt pin for instant fire detection. Table 3.3 summarizes all four sensors.

Table 3.3: Input sensor specifications

| Sensor Module | Measured Parameters & Range | Interface & Supply | Selection Reason |
| :--- | :--- | :--- | :--- |
| Bosch BME280 [13] | Temp (-40 to 85 C, +/-1 C), Humidity (0 to 100% RH), Pressure (300 to 1100 hPa) | I2C (`0x76`), 3.3 V (Isolated) | Accurate digital climate data plus humidity input for SGP30 |
| Sensirion SGP30 [14] | TVOC (0 to 60,000 ppb), eCO2 (400 to 60,000 ppm) | I2C (`0x58`), 3.3 V (Isolated) | Factory-calibrated digital gas sensor with humidity compensation |
| HLK-LD2410C [15] | Human presence (`none`, `moving`, `stationary`), distance up to 600 cm | UART (256,000 baud), 5 V | Detects still or fainted people via breathing motion without cameras |
| IR Flame Sensor | Near-infrared flame band (760 to 1100 nm), digital output | Digital GPIO (ISR), 3.3 V (Isolated) | Fast optical fire trigger cross-checked against heat and VOC levels |

### 3.4.3 Local Indicators and Actuators

Figure 3.6 shows the five local display, warning, and control modules attached to the Main Node and laboratory model.

![Figure 3.6: Local indicators and actuators.](figures/generated/grid_C_actuators_ui.png)

Each actuator activates automatically based on the active safety state. Table 3.4 lists their specs and safety roles.

Table 3.4: Indicator and actuator specifications

| Component | Operating Specification | Interface & Supply | Safety Function |
| :--- | :--- | :--- | :--- |
| 1.3-inch SH1106 OLED | 128 x 64 monochrome screen, I2C 100 kHz | I2C (`0x3C`), 3.3 V (Isolated) | Displays live Temp, Humidity, TVOC, eCO2, State, Radar, and IP |
| WS2812B RGB LED | Single-wire addressable LED strip, 5 V | GPIO 21 (330 Ohm), 5 V rail | Room-wide status light (Green, Yellow, Flash Yellow, Red, Blue) |
| 2-Channel 5 V Relay | Dual opto-isolated SPDT relays (IN1, IN2) | GPIO 5 & 6, 5 V rail | Switches the exhaust fans (CH1) and mist atomizer (CH2) |
| 2x 5 V DC Exhaust Fans | Two 5 V axial fans via Relay CH1 | Switched 5 V rail | Clears gas fumes or excess heat/humidity; forced OFF in fire |
| Ultrasonic Atomizer | 5 V misting module via Relay CH2 | Switched 5 V rail | Safely simulates fire mist suppression in State 3 without water damage |
| Active Buzzer Module | Low-level trigger PNP piezo buzzer | GPIO 7, 3.3 V (Isolated) | Beeps during gas leaks (States 1-2) and sounds continuously in fire |

## 3.5 Power Distribution and PCB Design

Many multi-sensor ESP32 projects reboot randomly when fans, relays, LED strips, or LoRa transmit bursts pull down the microcontroller voltage. To avoid brownouts during an emergency, the circuit uses separate power rails tied together at a single star ground.

### 3.5.1 Power Distribution

Figure 3.7 shows the finalized multi-rail power tree for both the Main Node and the Gateway Node.

![Figure 3.7: Multi-rail power distribution diagram.](figures/generated/diag_power_distribution.png)

On the Main Node, a ~12 V 3 A power adapter runs through a latching master toggle switch into an LM2596S buck converter tuned to approximately 5.10 V (~5.10 V) to compensate for slight voltage drop under load. This ~5.10 V rail splits cleanly into three paths: the ~5.10 V high-power rail (driving the two fans, ultrasonic atomizer, 2-channel relay, HLK-LD2410C radar, and WS2812B LED with a 1000 uF capacitor and 330 Ohm resistor), the ESP32-S3 `VIN` pin, and an external AMS1117-3.3V regulator.

Critically, no power is drawn from the ESP32-S3 onboard 3.3 V pin. Instead, the external Isolated 3.3 V Rail from the AMS1117-3.3V (regulated at ~3.30 V, filtered with 10 uF and 0.1 uF input capacitors plus 22 uF tantalum and 0.1 uF ceramic output capacitors) supplies all 3.3 V components: LoRa SX1278, BME280, SGP30, SH1106 OLED, IR flame sensor, and the active buzzer. Keeping all external 3.3 V loads off the ESP32-S3 internal regulator prevents overheating and stops voltage dips from resetting the processor. All grounds meet at the LM2596S `OUT-` star-ground point. On the Gateway Node, a separate 5 V USB-C adapter powers the XIAO ESP32C3, and its `5V` pin feeds a second dedicated AMS1117-3.3V strictly for the Gateway LoRa SX1278 receiver.

To keep the voltage rails clean and stable, three types of through-hole capacitors were placed directly on both PCBs, as shown in Figure 3.8. Ceramic 0.1 uF (`104`) capacitors sit right beside the AMS1117 and LoRa VCC pins to filter out fast high-frequency radio noise. Electrolytic 10 uF and 1000 uF capacitors handle bulk energy storage, with the 1000 uF capacitor acting as a local power reservoir for the WS2812B LED strip so rapid PWM color switching never drags down the 5 V rail. Low-ESR 22 uF tantalum capacitors sit on the AMS1117 3.3 V outputs to smooth sudden current drops during 120 mA LoRa transmit bursts and prevent regulator oscillation.

![Figure 3.8: Decoupling and bulk capacitors.](figures/generated/grid_capacitors.png)

### 3.5.2 Engineering Calculations

Five straightforward circuit calculations were checked before ordering the PCBs:

1. Total Current and Power Budget: Adding peak currents across the ESP32-S3 (~200 mA), HLK-LD2410C radar (~80 mA), all isolated 3.3 V devices (BME280 ~1 mA, SGP30 ~48 mA, OLED ~20 mA, flame ~10 mA, buzzer ~20 mA, and LoRa TX burst ~120 mA = ~219 mA total), WS2812B (~180 mA), relay coils (~140 mA), and active fans or atomizer (~350 mA) gives a worst-case 5 V rail load of about 1.17 A (~6.0 W). Because the LM2596S handles up to 3.0 A, it runs below 40% of its limit with plenty of safety margin. Normal idle power sits around 3.5 W to 4.9 W.
2. AMS1117-3.3V Heat Dissipation: Since the external AMS1117-3.3V powers all 3.3 V sensors, display, buzzer, and LoRa SX1278 together, worst-case peak current during a brief LoRa transmit burst is roughly 0.22 A (219 mA), well below its 800 mA limit. Peak heat dissipated across the regulator from ~5.10 V down to ~3.30 V is:

$$P_{diss} = (V_{in} - V_{out}) \times I_{peak} = (5.10\text{ V} - 3.30\text{ V}) \times 0.220\text{ A} = 0.396\text{ W}$$

   Normal steady-state draw without LoRa transmitting is only ~0.10 A (~0.18 W). Both figures stay safely under the ~0.8 to 1.0 W SOT-223 package limit without needing an external heatsink.
3. Shared I2C Pull-Up Resistance: Both the BME280 and SGP30 modules carry built-in 10 kOhm pull-up resistors on SDA and SCL. Wired in parallel on GPIO 8 and GPIO 9, their effective pull-up resistance is:

$$R_{eq} = \frac{10\text{ k}\Omega \times 10\text{ k}\Omega}{10\text{ k}\Omega + 10\text{ k}\Omega} = 5.0\text{ k}\Omega$$

   A 5.0 kOhm pull-up sits right inside the recommended 2.2 kOhm to 10 kOhm range for clean 100 kHz I2C signals without adding extra external resistors.
4. SGP30 Humidity Compensation Formula: To keep gas readings steady when lab humidity shifts, the firmware computes live absolute humidity (*AH*, in mg/m³) from BME280 temperature (*T*, in °C) and relative humidity (*RH*, in %) using the Sensirion Magnus equation [14]:

$$AH = 216.7 \times \frac{\frac{RH}{100} \times 6.112 \times \exp\left(\frac{17.62 \times T}{243.12 + T}\right)}{273.15 + T} \times 1000$$

5. LoRa Packet Size Limit: The complete Main Node telemetry JSON string is roughly 187 bytes long, leaving 68 bytes of spare room inside the 255-byte SX1278 packet limit.

Table 3.5 summarizes these calculated design checks.

Table 3.5: Electrical and signal calculations

| Design Parameter | Calculated Value | Component / Standard Limit | Status |
| :--- | :--- | :--- | :--- |
| Peak 5 V Rail Current (Worst Case) | ~1.17 A (~6.0 W) | LM2596S max 3.0 A | Safe (>60% headroom) |
| AMS1117 Peak Current & Heat (All 3.3 V Loads) | ~0.22 A / 0.40 W peak (0.18 W idle) | 800 mA max / ~0.8-1.0 W SOT-223 | Safe (no heatsink needed) |
| Combined I2C Pull-Up Resistance | 5.0 kOhm (`10k // 10k`) | 2.2 kOhm to 10 kOhm (100 kHz) | Optimal signal edges |
| WS2812B LED Protection | 1000 uF cap + 330 Ohm resistor | Blocks PWM voltage dips & noise | Verified |
| LoRa JSON Emergency Payload | ~187 bytes | SX1278 255-byte max FIFO | Safe (68 B spare) |

### 3.5.3 GPIO Pinout Allocation

Both microcontrollers were wired to stay clear of boot strapping pins (GPIO 0, 3, 45, and 46 on ESP32-S3; GPIO 2, 8, and 9 on ESP32-C3) so connected modules never block normal boot-up after a power cut. Tables 3.6 and 3.7 list the finalized pin maps.

Table 3.6: Main Node GPIO pinout

| Subsystem / Bus | Component Pin | ESP32-S3 GPIO | Wiring Notes |
| :--- | :--- | :--- | :--- |
| Shared I2C Bus (100 kHz) | SDA / SCL | GPIO 8 / GPIO 9 | BME280 (`0x76`), SGP30 (`0x58`), SH1106 OLED (`0x3C`) on Isolated 3.3 V |
| HLK-LD2410C Radar (UART1) | Radar TX / RX | GPIO 18 (RX) / GPIO 17 (TX) | Pre-crossed on PCB header; 256,000 baud HardwareSerial(1) |
| LoRa SX1278 (SPI Bus) | SCK / MISO / MOSI | GPIO 12 / GPIO 13 / GPIO 11 | SPI bus; powered by Isolated 3.3 V rail |
| LoRa SX1278 Control | CS / RST / DIO0 | GPIO 10 / GPIO 14 / GPIO 15 | Packet interrupt on DIO0 plus clean boot reset |
| IR Flame Sensor | Digital Out (DO) | GPIO 4 | Hardware interrupt (`CHANGE`); powered by Isolated 3.3 V |
| 2-Channel Relay Module | IN1 (Fan) / IN2 (Atomizer) | GPIO 5 / GPIO 6 | Controls 5 V exhaust fans (CH1) and atomizer (CH2) |
| Active Buzzer Module | Signal (I/O) | GPIO 7 | Powered from Isolated 3.3 V so 3.3 V HIGH turns PNP OFF |
| WS2812B RGB LED | Data In (DIN) | GPIO 21 | Protected by 330 Ohm series resistor and 1000 uF capacitor |

Table 3.7: Gateway Node SPI pinout

| Subsystem / Bus | Component Pin | XIAO Pin (GPIO) | Wiring Notes |
| :--- | :--- | :--- | :--- |
| LoRa SX1278 SPI Clock | SCK | D2 (GPIO 4) | Custom SPI avoids strapping pins D0, D8, and D9 |
| LoRa SX1278 SPI Data | MISO / MOSI | D3 (GPIO 5) / D4 (GPIO 6) | Configured in firmware via `SPI.begin(4, 5, 6, 7)` |
| LoRa SX1278 Control | CS / RST / DIO0 | D5 (GPIO 7) / D1 (GPIO 3) / D10 (GPIO 10) | Clean packet receive interrupt on every boot |
| Isolated RF Power | AMS1117 VIN / VOUT | 5V Pin -> ~3.30 V VOUT | XIAO onboard 3V3 pin left unused for cool 24/7 running |

### 3.5.4 Custom PCB and Prototype Assembly

Before routing the circuit boards, every sensor, regulator, decoupling capacitor, relay, and actuator connection for both the Main Node and Gateway Node was mapped out in a full wiring schematic. Figure 3.9 shows the complete circuit wiring diagram illustrating how the 12 V adapter, LM2596S buck converter, isolated AMS1117-3.3V rails, capacitors (`10 uF`, `100 nF`, `22 uF`, and `1000 uF`), `330 Ohm` LED data resistor, sensors, and relays tie together across both boards.

![Figure 3.9: Complete circuit wiring diagram.](figures/idp-schematic-diagram.png)

Instead of relying on loose breadboard jumper wires, both boards were laid out in EasyEDA Pro and ordered professionally. Figure 3.10 displays the EasyEDA two-layer PCB routing layouts showing red top copper traces, blue bottom copper traces, component placement zones, and star-ground connections for both boards.

![Figure 3.10: EasyEDA two-layer PCB layouts.](figures/generated/grid_easyeda_pcb.png)

Both custom two-layer FR-4 printed circuit boards, the Main Node (81.30 mm x 132 mm) and the Gateway Node (40 mm x 68 mm), were fabricated via JLCPCB in quantities of five bare units per design with a 1.6 mm thickness, 1 oz copper weight, green solder mask, white top silkscreen, and leaded HASL (Hot Air Solder Leveling) surface finish for manual through-hole assembly.

Every sensor, display, relay, and controller mounts into 2.54 mm female pin headers so any damaged module can be swapped out quickly without desoldering, while capacitors, resistors, barrel jack, and screw terminals are direct-soldered for solid mechanical strength. Figures 3.11 and 3.12 show the finished and soldered Main Node and Gateway Node PCBs from both sides.

![Figure 3.11: Main Node custom PCB.](figures/pcb_main_bare_top_bottom.png)

![Figure 3.12: Gateway Node custom PCB.](figures/pcb_gateway_top_bottom.png)

After testing every rail and connection on the bench, the Main Node PCB was fitted inside a compact black project box. The BME280, SGP30, HLK-LD2410C radar, OLED display, and WS2812B strip face outward through neat cutouts on the front panel for clean airflow and easy reading. The IR flame sensor, master power switch, and 433 MHz LoRa antenna sit on the top and side panels for a clear view of the room and strong radio signal, while the two 5 V exhaust fans and ultrasonic atomizer sit outside the box so water mist never touches the circuit board.

Figures 3.13 to 3.16 show the outside and inside of the Main Node box, the assembled Gateway Node, and the complete desktop laboratory demonstration setup.

![Figure 3.13: Main Node exterior assembly.](figures/assembly_main_outside_overview.png)

![Figure 3.14: Main Node interior assembly.](figures/assembly_main_inside_overview.png)

![Figure 3.15: Gateway Node assembly.](figures/assembly_gateway_overview.png)

![Figure 3.16: Complete laboratory prototype.](figures/assembly_diorama_final.jpeg)

## 3.6 Firmware Architecture and Control Logic

Both microcontroller programs were written and flashed using Arduino Integrated Development Environment (IDE 2.3.11) with the Espressif `esp32` board package (`v3.x`), configured for `16 MB Flash`, `OPI PSRAM`, a custom partition table (`partitions.csv`), and the `arduino-littlefs-upload` plugin for webpage files. Source code collaboration across all four members was managed on GitHub using separate folders (`firmware/`, `backend/`, `frontend/`, and `docs/`) with `.gitignore` rules keeping Wi-Fi and MQTT passwords out of the repository, while GitHub Actions automatically compiles firmware and LittleFS `.bin` release files for remote OTA updates.

To make sure slow Wi-Fi retries or web page loads never delay an emergency alarm, the Main Node firmware (`v2.0`) splits hardware control and networking across the two CPU cores of the ESP32-S3 using FreeRTOS (Real-Time Operating System).

### 3.6.1 Dual-Core FreeRTOS Architecture

Figure 3.17 shows how tasks are divided between Core 1 and Core 0 and how they pass data safely.

![Figure 3.17: Dual-core FreeRTOS architecture.](figures/generated/diag_freertos_architecture.png)

Core 1 handles all time-critical hardware work. A hardware interrupt (`onFlameISR` on GPIO 4) catches flame triggers immediately. Every 1 second, Core 1 reads the BME280 and SGP30 over 100 kHz I2C, updates SGP30 humidity compensation, parses continuous 256,000-baud frames from the HLK-LD2410C radar (`none`, `moving`, or `stationary` with distance in cm), refreshes the OLED display, and runs the five-state safety rules to drive local GPIO pins directly.

Core 1 shares the latest readings safely with Core 0 using a FreeRTOS Mutex (`sensorMutex`) and sends outgoing payloads through a non-blocking queue (`telemetryQueue`). Core 0 runs all network jobs: the three-tab LittleFS admin portal (`WebServer` on port 80), secure WebSocket MQTT publishing through a custom `WsClientBridge` class, automatic 433 MHz LoRa radio backup when Wi-Fi drops, and remote GitHub OTA updates.

### 3.6.2 Sensor Fusion Logic and Firmware Flowchart

The control logic on Core 1 combines flame, temperature, humidity, and TVOC gas readings so the board reacts properly to each hazard without causing unnecessary false alarms. Figure 3.18 shows the full Main Node firmware flowchart from startup through sensor reading, state selection, and Wi-Fi or LoRa transmission.

![Figure 3.18: Main Node firmware flowchart.](figures/Firmware%20Flowchart.png)

Following Figure 3.18, the board initializes every module at boot, reads live sensor values continuously, and checks priority conditions in order: Sensor Fault (State 4), Confirmed Fire (State 3), Severe Gas Leak (State 2), Minor Gas Leak (State 1), and Normal operation (State 0). If primary Wi-Fi is available, alerts upload straight to Mosquitto, Node-RED, and InfluxDB; if Wi-Fi drops, the backup payload transmits via 433 MHz LoRa to the secondary XIAO ESP32C3 gateway. In the final firmware code, State 3 fire detection also cross-checks elevated TVOC or rapid temperature rise alongside flame detection, and exhaust fan ventilation supports automated room airflow when gas or environmental thresholds are exceeded while forcing the fan OFF during confirmed fire. Table 3.8 summarizes the finalized five-state rules in `main_node.ino`.

Table 3.8: Five-state sensor fusion matrix

| Safety State | Exact Firmware Condition | LED Indicator | Exhaust Fan | Atomizer (Sprinkler) | Buzzer Pattern | Publish Rate |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| State 0: Normal | `TVOC <= 500 ppb` AND `Flame == 0` | Solid Green | OFF | OFF | OFF | 3 min avg + instant radar |
| State 1: Warning (Minor Leak) | `500 < TVOC <= 1500 ppb` AND `Flame == 0` | Solid Yellow | ON | OFF | Beep 2x / 2 s | 1 Hz burst + instant alert |
| State 2: Critical (Severe Leak) | `TVOC > 1500 ppb` AND `Flame == 0` | Flashing Yellow | ON (Full) | OFF | Beep 2x / 1 s | 1 Hz burst + instant alert |
| State 3: Emergency (Fire) | `Flame == 1` AND (`Temp >= 45 C` OR `TVOC >= 500 ppb` OR rapid rise) | Flashing Red | FORCED OFF | ON (Mist) | Continuous ON | 1 Hz burst + instant alert |
| State 4: Sensor Glitch | `Flame == 1` AND `Temp < 45 C` AND `TVOC < 500 ppb` | Solid Blue | OFF (Locked) | OFF (Locked) | OFF (Muted) | 3 min + fault alert |

Two built-in safety rules protect the room automatically. First, in State 3 (Fire), the exhaust fans shut OFF immediately so fresh air is not pulled onto the flames, while the ultrasonic atomizer starts misting. Second, if the flame sensor triggers by itself with normal temperature and clean air (State 4), the board shows solid blue, keeps all evacuation outputs locked OFF, and notifies staff to check the sensor.

For cleaner cloud storage, the board uses two publishing speeds. In normal conditions (States 0 and 4), environmental readings are averaged over 3 minutes, while radar occupancy changes (`none`, `moving`, `stationary`) publish right away. The moment any hazard state starts, the board overrides the 3-minute timer, sends an instant alert, and switches to 1 Hz live streaming throughout States 1, 2, and 3.

### 3.6.3 Embedded Admin Portal and Remote OTA

Instead of hardcoding Wi-Fi passwords inside the Arduino sketch, both nodes host a password-protected three-tab webpage stored in LittleFS (`v1.6` on Main Node, `v1.1` on Gateway), with automatic hotspot fallback (`192.168.4.1`) whenever Wi-Fi is not set up. Figures 3.19 and 3.20 show all three embedded tabs running live on both the Main Node (`lab_main_s3`) and the Gateway Node (`lab_gateway_xiao`).

![Figure 3.19: Main Node embedded web portal.](figures/ESP32%20GUI.png)

![Figure 3.20: Gateway Node embedded web portal.](figures/ESP32%20GUI%20%28Gateway%29.png)

The Dashboard tab lets admins scan Wi-Fi networks, change login details, and monitor board health (chip temperature, free heap, Wi-Fi signal, CPU speed, and uptime). On the Main Node, the bottom section displays live sensor readings with a one-click `Refresh SGP30` reset button, while on the Gateway Node (`192.168.0.157`, `FW v1.3 / FS v1.1`) it tracks `LoRa 433 MHz: Active (RX)`, forwarded packet count, and last LoRa RSSI. The IoT & Alerts tab only needs a `Device Name`, shows live MQTT and Telegram connection badges, sets optional summary timers, and lists the fleet bot commands.

The System Update tab handles both manual `.bin` uploads and one-click GitHub OTA updates compiled automatically by GitHub Actions into dual 4 MB flash partitions (`app0` and `app1`). Before writing new LittleFS files, `config.json` is backed up to RAM so Wi-Fi and MQTT settings are never lost. As a safety guard, `/update` returns HTTP 403 Forbidden whenever the room is not in `STATE_NORMAL`, stopping anyone from rebooting the device during an active leak or fire.

## 3.7 Cloud Backend and Web Dashboard

Splitting the cloud side into separate containers makes each service simple to debug, secure, and expand across multiple laboratory rooms.

### 3.7.1 Azure Docker Stack and Cloudflare Tunnel

All backend services run inside Docker Compose on a Microsoft Azure Linux virtual machine (`Standard_B2ats_v2`, 2 vCPUs, 1 GiB RAM plus 2 GiB swap, Ubuntu 24.04 LTS). Instead of exposing raw server ports online, an outbound-only Cloudflare Zero Trust Tunnel (`cloudflared`) publishes encrypted HTTPS/WSS subdomains under `ikmaliman.my` and protects the Node-RED and InfluxDB admin pages behind One-Time Password (OTP) login. Figure 3.21 shows the cloud architecture.

![Figure 3.21: Cloud backend architecture.](figures/generated/diag_cloud_security.png)

Eclipse Mosquitto 2.0 authenticates every board using one shared, restricted fleet login (`esp32_fleet`) controlled by topic Access Control Lists (ACLs). Each board can only publish to its own topics and read its own command topic (`+/cmd`), so adding more rooms later needs zero server reconfiguration. Table 3.9 shows the MQTT topic layout.

Table 3.9: Fleet MQTT topic contract

| Direction | MQTT Topic | Retain | Purpose |
| :--- | :--- | :-: | :--- |
| ESP -> Cloud | `<node>/telemetry` | No | Sensor readings, state (0-4), radar `presence_type`, `distance_cm`, optional `via: lora_gateway` |
| ESP -> Cloud | `<node>/boot` | Yes | LAN IP, board name, SSID, RSSI, FW/FS version, LoRa status; sends boot notice to Telegram |
| ESP -> Cloud | `<node>/online` | Yes | `"online"` when connected; MQTT LWT automatically sends `"offline"` on unexpected drop |
| ESP -> Cloud | `<node>/health` | No | Live chip temp, free heap, RSSI, uptime, and Gateway LoRa counter on `/health` command |
| ESP -> Cloud | `<node>/ota/status` | No | Live GitHub OTA status (`checking`, `up_to_date`, `downloading`, `success`, `blocked`) |
| ESP -> Cloud | `<node>/alert` | No | Embedded portal test messages and periodic summary notices |
| Cloud -> ESP | `<node>/cmd` | No | Remote commands (`health`, `ota`, `reboot`) sent from Telegram or Admin web panel |
| Cloud -> All ESP | `nodered/telegram/status` | Yes | `"connected"` or `"offline"` status shown live on every ESP32 portal |

### 3.7.2 Node-RED and Fleet Telegram Hub

Node-RED 4.0 connects the MQTT broker, database, web dashboard, and notification services across four flow tabs shown in Figure 3.22.

![Figure 3.22: Node-RED backend flows.](figures/generated/grid_nodered_flows.png)

Incoming sensor packets follow three parallel paths. First, every 1 Hz hazard packet goes straight to WebSocket `/ws/telemetry` so the web dashboard updates live. Second, database writes pass through a 10-second rate limiter before entering InfluxDB v2 (`lab_safety` bucket) so prolonged emergencies do not flood disk space.

Third, a Report-by-Exception (RBE) filter checks for state changes before firing the Centralized Fleet Telegram Hub and Firebase Cloud Messaging (FCM) browser alerts. Hosting one single Telegram Bot on Node-RED instead of running bot libraries on each ESP32 fixes Telegram `409 Conflict` errors, avoids duplicate messages, frees 50 to 70 KB of RAM per board, and supports interactive fleet commands (`/nodes`, `/status`, `/sensors`, `/health`, `/ota`, `/help`) across all rooms.

### 3.7.3 Netlify Web Dashboard

The frontend (`iotdashboard.ikmaliman.my`) is built with modular Vanilla HTML5, CSS3, and ES6 JavaScript hosted directly on Netlify with no heavy build step. Guest users can open the link without logging in to view live SVG gauges, radar and flame cards, Chart.js comparison graphs with a crosshair ruler, historical tables, safety alert logs, and multi-sheet SheetJS `.xlsx` Excel exports. Admin users sign in through Clerk (`@clerk/clerk-js@5`), verified server-side by Node-RED via RS256 JWKS tokens, to auto-discover online boards, add or edit room tabs, and trigger safe remote OTA updates.

## 3.8 Modern Engineering Tools

Building both custom PCBs, dual-core firmware, Docker cloud services, and a live web dashboard meant working with several modern engineering tools. Every tool brought helpful features along with real limits that the team had to solve during development. Table 3.10 lists each tool, its benefits, the constraint encountered, and the practical fix built to work around it.

Table 3.10: Modern engineering tools analysis

| Modern Tool / Platform | Role in Project | Main Benefits | Constraint Encountered | Workaround / Solution Built |
| :--- | :--- | :--- | :--- | :--- |
| EasyEDA Pro & JLCPCB | Schematics & dual 2-layer FR-4 PCB fabrication | Clean wiring, sturdy THT assembly, 5 bare boards per design at low cost | ESP32-S3 clone pin-width differences (25.4 vs 22.86 mm) and swapped OLED pins | Added dual alternate header footprints (`U1_R_ALT` and Option A/B OLED headers) on the PCB |
| Arduino IDE 2.3.11 + FreeRTOS + LittleFS | Dual-core C++ coding & flash storage | Fast sensor libraries, core pinning, saved JSON config files | Writing to LittleFS pauses flash cache and can trip the Flame ISR watchdog | Added a safe write wrapper that detaches GPIO 4 ISR briefly and backs up `config.json` in RAM during OTA |
| Custom `WsClientBridge` + PubSubClient | Encrypted MQTT over WebSockets (`WSS :443`) | Passes cleanly through campus Wi-Fi firewalls blocking port 1883 | `PubSubClient` only supports raw TCP sockets, not WebSockets | Wrote a custom C++ `WsClientBridge` adapter with a 1 KB ring buffer to wrap binary WebSocket frames |
| GitHub Actions CI/CD | Auto-compiling `.bin` OTA releases | Automated firmware builds and version tracking on every Git push | Risk of rebooting the device during a hazard or re-flashing the same version | Added a strict version check in `version.json` and an HTTP 403 `STATE_NORMAL` lock on `/update` |
| Azure VM + Docker Compose | Self-hosted Linux backend (`B2ats_v2`) | Full database control, zero vendor lock-in, clean container separation | Student VM has only 1 GiB RAM to run four containers at once | Added a 2 GiB Linux swap file and strict container memory caps (128M, 384M, 512M) |
| Cloudflare Zero Trust Tunnel | Secure HTTPS/WSS access & OTP admin gate | Zero open VM firewall ports, auto TLS 1.3, OTP login for Node-RED/InfluxDB | Standard raw TCP MQTT cannot pass through an HTTPS web tunnel | Enabled Mosquitto WebSocket listener (`:8083 /mqtt`) mapped to `wss://lab-mqtt.ikmaliman.my/mqtt` |
| Node-RED 4.0 + InfluxDB v2.7 | Data routing, TSDB & Telegram Hub | Fast visual flows, Flux time-series queries, built-in rate limits | Running separate Telegram bots on two ESP32 boards caused `409 Conflict` & low RAM | Moved all Telegram polling to a single Fleet Hub on Node-RED with RBE filtering and 10 s DB rate limit |
| Netlify + ES6 JS + Clerk + FCM | Web dashboard, admin login & push alerts | Fast global hosting, zero build chain, secure JWT login, background push | WebSocket and FCM could show two pop-ups for the same emergency | Built a shared notification deduplication queue matching event keys across WebSocket and FCM |

As shown in Table 3.10, overcoming real hardware, flash-memory, RAM, and campus-firewall constraints required building custom engineering solutions rather than just plugging tools together out of the box.

## 3.9 Chapter Summary

This chapter walked through the seven-stage project workflow, 113-respondent survey results, dual-node hardware design, corrected isolated 3.3 V power distribution and calculations, JLCPCB FR-4 custom PCB fabrication, dual-core FreeRTOS firmware with five-state fusion, decoupled Azure cloud backend, and modern tool workarounds. Chapter 4 presents the bench and live test results from the completed prototype.

---

# CHAPTER 4: RESULTS AND DISCUSSION

## 4.1 Initial Hardware and Power Testing

Before moving the circuit onto custom PCBs, all sensors, relays, and the active buzzer were first wired on a solderless breadboard and checked with a dedicated diagnostic sketch (`polarity_and_hardware_test.ino`) inside Arduino IDE 2.3.11. This early bench check confirmed clean I2C detection for the SH1106 OLED (`0x3C`), SGP30 (`0x58`), and BME280 (`0x76`), verified relay and buzzer trigger polarity, and checked USB firmware flashing. Figure 4.1 shows the initial breadboard setup connected to the laptop during firmware testing.

![Figure 4.1: Initial breadboard hardware and firmware test.](figures/Initial%20Hardware%20and%20Firmware%20testing.jpeg)

After soldering the custom Main Node PCB, every voltage rail was tested with a digital multimeter (XL830L) under live power before starting full firmware and wireless tests. Checking the rails first guarantees that every sensor gets steady power and the ESP32-S3 will not reboot when fans, relays, LEDs, or LoRa transmissions draw current.

Figure 4.2 shows the multimeter readings across the three power stages on the Main Node, and Table 4.1 compares each measured value with its target voltage.

![Figure 4.2: Power rail voltage measurements.](figures/generated/grid_power_rails.png)

Table 4.1: Power rail voltage results

| Power Stage | Nominal Target | Initial Bench Reading | Operating Tolerance | Assessment |
| :--- | :---: | :---: | :---: | :--- |
| Main DC Adapter Input (`J_DC_IN`) | ~12.0 V | ~12.7 V (12.74 V shown) | +/-10% (within 40 V LM2596S max) | Normal unloaded adapter tolerance; safe input |
| LM2596S Buck Output (5 V Rail) | ~5.10 V | ~5.12 V (5.12 V shown) | +/-0.15 V | Close to target before fine trimmer calibration |
| Isolated AMS1117 3.3 V Rail | ~3.30 V | ~3.30 V (3.30 V shown) | +/-0.05 V | Steady ~3.30 V feeding all 3.3 V modules |

As listed in Table 4.1, all three voltage stages stayed close to their nominal targets (~12 V input, ~5.10 V buck rail, and ~3.30 V isolated rail). The multimeter photos in Figure 4.2 were taken during initial bench checks before final trimmer calibration, so the wall adapter read slightly above 12 V (~12.7 V unloaded) and the buck converter sat around ~5.12 V, both well inside normal electrical limits. Meanwhile, the isolated AMS1117 regulator held steadily at ~3.30 V while powering all 3.3 V modules (BME280, SGP30, OLED, IR flame sensor, active buzzer, and LoRa SX1278). Across repeated tests turning on the exhaust fans, mist atomizer, buzzer, and RGB LEDs, the ESP32-S3 never browned out or reset, proving that keeping all external 3.3 V loads off the ESP32-S3 onboard regulator works well.

## 4.2 Sensor Validation

Each sensor was checked individually with simple, safe test triggers before testing full five-state logic. Testing one module at a time confirms proper I2C/UART/GPIO connections and realistic physical sensitivity. On the compact 128 x 64 OLED screen, short labels `ST0` through `ST4` are used to display Safety States 0 to 4 (Normal, Warning, Critical, Emergency Fire, and Sensor Glitch).

### 4.2.1 BME280 Climate Sensor

To test temperature and humidity tracking, a controlled heat source was placed near the BME280 while recording the live OLED display. Figure 4.3 shows the readings before and after applying heat.

![Figure 4.3: BME280 sensor test.](figures/test_bme280.png)

At normal room conditions, the BME280 read 32.9 C and 63.1% relative humidity (`ST0: NORMAL`). After applying heat, temperature climbed smoothly by +3.7 C to 36.6 C, while relative humidity dropped by 6.6 percentage points to 56.5%. This drop matches normal air temperature and humidity behavior because warmer air holds more water vapor, which lowers relative humidity. Both values changed cleanly without I2C glitches.

### 4.2.2 SGP30 Air Quality Sensor

To verify gas leak detection safely, alcohol vapor (rubbing alcohol) was held briefly near the front vent beside the SGP30. Figure 4.4 captures the before-and-after change on the OLED screen.

![Figure 4.4: SGP30 gas sensor test.](figures/test_sgp30_stimulus.png)

In clean room air, the SGP30 stayed at a normal baseline of 126 ppb TVOC and 400 ppm eCO2 (`ST0: NORMAL`). As soon as alcohol vapor reached the sensor, TVOC jumped quickly to its maximum 60,000 ppb ceiling and eCO2 passed 4,082 ppm, immediately switching the board into `ST2: CRITICAL (TOXIC LEAK)`. After the exhaust fans cleared the air, readings fell smoothly back toward normal levels.

### 4.2.3 HLK-LD2410C Radar Sensor

To check whether the 24 GHz mmWave radar detects still occupants better than a standard PIR sensor, a tester walked near the box and then sat completely still. Figure 4.5 shows both radar readings on the OLED display.

![Figure 4.5: HLK-LD2410C radar presence test.](figures/test_radar_presence.png)

While the person was moving, the screen displayed `Radar: Moving 30cm`. When the person stopped and sat still, it switched cleanly to `Rad: Stationary 82cm` instead of showing the room as empty. This confirms the radar can detect seated or fainted people via breathing motion while avoiding any camera privacy issues.

### 4.2.4 IR Flame Sensor

To verify both flame sensitivity and false-alarm protection, a small flame source was briefly shown to the top IR flame sensor without raising room temperature past 45 C or elevating TVOC past 500 ppb. Figure 4.6 shows the sensor LED and OLED screen response.

![Figure 4.6: IR flame glitch test.](figures/test_flame_controlled.png)

Before the test, the flame module LED stayed off (`Flm: 0`, `ST0: NORMAL`, `T: 32.3 C`, `TVOC: 28 ppb`). When exposed to isolated infrared light, the module LED lit up and triggered the GPIO 4 interrupt immediately (`Flm: 1`). Because temperature (32.3 C) and TVOC (0 ppb) confirmed there was no actual fire heat or smoke, Core 1 flagged `ST4: SENSOR GLITCH` and kept all evacuation alarms locked off.

Table 4.2 summarizes all four individual sensor checks.

Table 4.2: Sensor validation summary

| Sensor Subsystem | Baseline Reading | Test Reading | Observed Result | Status |
| :--- | :--- | :--- | :--- | :---: |
| BME280 (I2C `0x76`) | 32.9 C, 63.1% RH | 36.6 C, 56.5% RH | +3.7 C rise with expected -6.6% RH drop | Pass |
| SGP30 (I2C `0x58`) | 126 ppb TVOC, 400 ppm eCO2 | 60,000 ppb TVOC, >4,082 ppm eCO2 | Fast jump triggering `ST2: CRITICAL` | Pass |
| HLK-LD2410C (UART1) | `Moving 30 cm` | `Stationary 82 cm` (and `417 cm` in room test) | Clear 3-state tracking (`none`, `moving`, `stationary`) | Pass |
| IR Flame (GPIO 4 ISR) | `Flm: 0` (LED OFF) | `Flm: 1` (LED ON, 32.3 C, 0 ppb) | Instant ISR safely isolated as `ST4: SENSOR GLITCH` | Pass |

## 4.3 Safety State Testing

Once all individual sensors passed bench testing, the complete five-state sensor fusion logic was tested on the assembled Main Node box and checked live on the Netlify web dashboard at the same time.

### 4.3.1 Physical Prototype States (States 0 to 4)

Figure 4.7 displays the Main Node prototype during live tests of all five states, showing the OLED state text (`ST0` through `ST4`), matching WS2812B LED colors, spinning exhaust fans during gas leaks, and ultrasonic mist activation during confirmed fire.

![Figure 4.7: Physical prototype states (States 0 to 4).](figures/generated/grid_states_physical.png)

Table 4.3 records the exact OLED readings and actuator outputs observed during the tests in Figure 4.7.

Table 4.3: Physical state test results

| Tested State | Measured OLED Readings | LED Output | Exhaust Fan | Atomizer | Buzzer | Result |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| State 0: Normal | T: 32.7 C, H: 65.3%, TVOC: 95 ppb, Flm: 0, Moving 66 cm | Solid Green | OFF | OFF | OFF | Pass |
| State 1: Warning | T: 32.9 C, H: 64.7%, TVOC: 795 ppb, Flm: 0, Moving 63 cm | Solid Yellow | ON | OFF | Beep 2x / 2 s | Pass |
| State 2: Critical | T: 32.8 C, H: 65.1%, TVOC: 29,849 ppb, CO2: 5,106 ppm, Flm: 0 | Flashing Yellow | ON (Full) | OFF | Beep 2x / 1 s | Pass |
| State 3: Emergency Fire | T: 32.7 C, H: 65.4%, TVOC: 7,419 ppb, CO2: 2,148 ppm, Flm: 1 | Flashing Red | FORCED OFF | ON (Mist) | Continuous ON | Pass |
| State 4: Sensor Glitch | T: 32.6 C, H: 65.3%, TVOC: 96 ppb, CO2: 400 ppm, Flm: 1 | Solid Blue | OFF (Locked) | OFF (Locked) | OFF (Muted) | Pass |

Every test matched the planned logic table with zero conflicting outputs. In State 3 (Fire), when both optical flame (`Flm: 1`) and heavy combustion fumes (`7,419 ppb`) were present together, the board immediately turned the exhaust fans OFF so they would not blow oxygen onto the fire, started the ultrasonic mist atomizer, flashed red LEDs, and sounded the buzzer continuously. In State 4 (`Flm: 1` with normal `32.6 C` and clean `96 ppb` air), the LED turned blue and all alarms stayed off.

### 4.3.2 Web Dashboard State Synchronization

To confirm remote staff see the same live status without lag, the Netlify dashboard (`iotdashboard.ikmaliman.my`) was checked across all five states via WebSocket `/ws/telemetry`. Figures 4.8 and 4.9 show the live dashboard views for States 0 to 3 and State 4.

![Figure 4.8: Web dashboard (States 0 to 3).](figures/Web%20Dashboard%20%28State%200-3%29.png)

![Figure 4.9: Web dashboard (State 4).](figures/Web%20Dashboard%20%28State%204%29.png)

The web gauges, state banners, and publish-rate tags updated right in sync with the hardware. States 0 and 4 showed `Periodic (3 min avg)` mode, while States 1, 2, and 3 switched immediately to `Real-Time Burst (1 Hz)` along with matching actuator badges (`EXHAUST FAN FORCED OFF`, `SPRINKLER / ATOMIZER ON (SUPPRESSING)`).

## 4.4 Cloud and Dashboard Results

### 4.4.1 Azure Docker Resource Usage and MQTT Security

Running all four cloud services smoothly on a small student Azure virtual machine (`Standard_B2ats_v2`, 1 GiB RAM plus 2 GiB swap) was tested using `docker stats --no-stream` and `free -h`. Figure 4.10 shows the recorded resource usage (with server and client IP addresses redacted for security).

![Figure 4.10: Azure VM Docker statistics.](figures/generated/redacted_docker_azure.png)

Table 4.4 lists the CPU and memory used by each Docker container.

Table 4.4: Azure container resource usage

| Container Service | CPU Usage | Memory Used / Limit | % of Limit | Stability Check |
| :--- | :---: | :---: | :---: | :--- |
| `lab_nodered` (Node-RED 4.0) | 0.05% | 77.63 MiB / 384 MiB | 20.22% | Light load; handles MQTT, REST, WS, Telegram & FCM |
| `lab_influxdb` (InfluxDB v2.7) | 0.04% | 72.90 MiB / 512 MiB | 14.24% | Steady writes with 10 s rate limit |
| `lab_cloudflared` (Tunnel) | 0.20% | 19.57 MiB / 128 MiB | 15.29% | Encrypted HTTPS/WSS tunnel with very low overhead |
| `lab_mosquitto` (Mosquitto 2.0) | 0.03% | 1.97 MiB / 128 MiB | 1.54% | Tiny footprint with username/password ACL security |
| **Total Stack Usage** | **0.32%** | **172.07 MiB / 837 MiB VM** | **~20.6% RAM** | **433 MiB RAM + 1.7 GiB Swap free; disk 11.0% used** |

Using only 0.32% CPU and 172.07 MiB of RAM across all four containers leaves plenty of spare capacity to connect many more laboratory rooms later without paying for a bigger server.

Figure 4.11 verifies Mosquitto login security and live JSON messages using `mosquitto_sub` (with the password redacted). Entering a wrong password was rejected immediately (`Connection Refused: not authorised`), and authenticated subscription showed clean telemetry packets on `lab_main_s3/telemetry` with all 12 expected fields.

![Figure 4.11: Mosquitto MQTT telemetry verification.](figures/generated/redacted_mqtt_broker.png)

### 4.4.2 InfluxDB Storage, Analytics, and Admin Control

Figure 4.12 confirms steady data logging inside the InfluxDB v2 `lab_safety` bucket (`lab_telemetry` measurement), clearly capturing TVOC spikes from controlled gas tests while normal background logs remain neat.

![Figure 4.12: InfluxDB v2 data storage.](figures/InfluxDB.png)

On the web dashboard, Figure 4.13 shows the Historical Sensor Line Graph in 3-sensor Compare Mode (Temperature, Humidity, and Pressure over 1 hour with 186 plotted points) alongside the searchable Historical Sensor Data Table (190 rows with Malaysia Time timestamps and status tags).

![Figure 4.13: Historical chart and data table.](figures/Historical%20Line%20and%20Table.png)

To help lab staff save incident logs (requested by 41.3% of surveyed staff), Figure 4.14 shows the one-click Excel (`.xlsx`) export modal and resulting workbook containing `Telemetry` and `Summary` sheets. Figure 4.15 confirms the Clerk-authenticated Admin Room Management panel automatically detecting both online boards (`lab_main_s3` at `192.168.0.29`, FW `v2.0` and `lab_gateway_xiao` at `192.168.0.157`, FW `v1.3`).

![Figure 4.14: Excel telemetry export.](figures/Excel%20Export.png)

![Figure 4.15: Admin room management.](figures/Admin%20Room%20Management.png)

### 4.4.3 Alerts, Fleet Commands, and Safety Interlocks

Emergency notifications were checked on both Telegram and desktop Chrome push alerts. Figure 4.16 shows the four Telegram hazard messages sent automatically by Node-RED for States 1, 2, 3, and 4, each reporting live temperature, humidity, TVOC, eCO2, flame status, human radar occupancy with distance in cm, and Malaysia Time timestamp.

![Figure 4.16: Telegram hazard alerts (States 1 to 4).](figures/Hazard%20Alert%20%28State%201-4%29.png)

Showing radar occupancy (`Moving (95 cm)`, `Stationary / Still (80 cm)`, `Stationary / Still (145 cm)`, `No Target (Empty)`) inside each message lets staff tell immediately if someone is inside the lab before opening the door. Figure 4.17 confirms that Firebase Cloud Messaging (FCM) also triggers native Chrome push pop-ups (`Lab Safety Alert: CRITICAL (SEVERE TOXIC LEAK)`) even when another tab is open.

![Figure 4.17: Browser FCM push alert.](figures/Browser%20FCM%20Push.png)

Figure 4.18 verifies all six interactive Telegram Bot fleet commands: `/help`, `/nodes` (listing both online boards with LAN IPs, firmware versions, and RSSI `-42 dBm` / `-49 dBm`), `/status`, `/sensors`, `/health`, and `/ota lab_main_s3` (confirming the version check: `System is already up to date (Firmware v2.0, LittleFS v1.6)`).

![Figure 4.18: Telegram fleet bot commands.](figures/generated/grid_telegram_fleet.png)

To verify automatic node disconnection tracking, both boards were powered on and then unplugged suddenly while monitoring Telegram. Figure 4.19 confirms that booting sends an immediate `NODE ONLINE` message with each board's LAN IP address, while an unexpected drop causes Mosquitto to fire an automatic Last Will and Testament (`NODE OFFLINE (LWT)`) alert for both `lab_main_s3` and `lab_gateway_xiao`.

![Figure 4.19: MQTT online and offline (LWT) alerts.](figures/LWT.png)

The firmware OTA safety interlock was also tested live by trying to run an update while the room was in an active hazard state. Figure 4.20 confirms that `/update` blocked the request immediately on both the ESP32 embedded web portal (`Safety Interlock Active: OTA updates are blocked while the laboratory is not in State 0 (Normal)!`) and Telegram (`OTA UPDATE (BLOCKED)`), preventing any accidental reboot during an emergency.

![Figure 4.20: OTA safety interlock verification.](figures/Safety%20Interlock.png)

## 4.5 LoRa Fallback and Latency

### 4.5.1 LoRa Fallback Testing

Because 84.8% of surveyed laboratory staff worried about Wi-Fi dropouts, primary Wi-Fi on the Main Node was turned off intentionally during live operation. As soon as Wi-Fi disconnected, Core 0 switched automatically to the 433 MHz LoRa SX1278 module (`Sync Word 0xF3`, CRC enabled) and sent the JSON packet to the Gateway Node (Seeed Studio XIAO ESP32C3), which forwarded it to Azure.

Figure 4.21 confirms failover working on both the web dashboard and Telegram at the same time.

![Figure 4.21: LoRa fallback activation (-71 dBm).](figures/LoRa%20Activated.png)

The web dashboard immediately displayed `Wi-Fi Down (LoRa)` and `433 MHz LoRa Fallback (-71 dBm)`, while Telegram received the full sensor and radar readings (`31.1 C`, `67.7%`, `499 ppb TVOC`, `Stationary / Still (417 cm)`) clearly marked `Route: lora_gateway (RSSI -71 dBm)`. An RSSI of -71 dBm indicates a strong indoor radio link well above the SX1278 receiver floor (around -120 dBm).

### 4.5.2 Response Latency Comparison

Response delays were measured across all three paths: local GPIO actuation on Core 1, primary Wi-Fi cloud alerting, and 433 MHz LoRa fallback alerting. Figure 4.22 and Table 4.5 compare these timings against the 5.0 s project target and the published laboratory system by Qin et al. (2025) [9].

![Figure 4.22: Response latency comparison.](figures/generated/diag_latency_benchmark.png)

Table 4.5: Response latency comparison

| Safety / Alert Path | Project Target | Measured Latency | Literature Comparison | Result |
| :--- | :---: | :---: | :--- | :---: |
| Local Edge Actuation (Core 1 GPIO / ISR) | < 1.0 s | 0.0 s (Instant) | Faster than Qin et al. [9] (0.3 to 5.5 s) | Exceeds Target |
| Primary Wi-Fi WSS MQTT -> Dashboard & Telegram | < 5.0 s | 0.5 s | 10x faster than 5.0 s target | Exceeds Target |
| 433 MHz LoRa Fallback -> XIAO Gateway -> Telegram | < 5.0 s | 1.0 s | 5x faster than 5.0 s target; faster than [9] max (5.5 s) | Exceeds Target |

Reaching 0 s local actuation, 0.5 s Wi-Fi alerting, and 1.0 s LoRa failover confirms that keeping hardware logic on Core 1 and networking on Core 0 delivers fast, dependable response times well within the 5.0 s goal.

## 4.6 Troubleshooting

During assembly and software integration, five practical bugs came up and were fixed permanently in hardware and firmware. Table 4.6 documents each problem, its cause, and the fix applied.

Table 4.6: Troubleshooting summary

| Problem Found | Root Cause | Permanent Fix Applied |
| :--- | :--- | :--- |
| Active buzzer stayed faintly ON when GPIO was HIGH | Low-level PNP buzzer powered at 5 V cannot turn fully OFF with a 3.3 V GPIO HIGH signal (1.7 V drop across emitter-base) | Moved buzzer supply to the Isolated 3.3 V rail so 3.3 V HIGH leaves 0 V across V_BE and turns it completely OFF |
| Gateway XIAO ESP32C3 hung on boot with LoRa plugged in | Default SPI pins overlapped ESP32-C3 boot strapping pins (GPIO 2, 8, 9), trapping the chip in boot mode | Routed custom strapping-safe SPI pins `SPI.begin(4, 5, 6, 7)` (`D2-D5`, `RST=D1`, `DIO0=D10`) on the custom PCB |
| Running Telegram bots on two ESP32s gave `409 Conflict` & low RAM | Polling one Bot Token from multiple boards caused API conflicts and used 50-70 KB TLS RAM per MCU | Moved all Telegram messaging to a single Fleet Telegram Hub on Node-RED |
| SGP30 stayed stuck at `0 ppb / 400 ppm` after long power-off | Loading old saved baselines from `/baseline.txt` skewed the sensor compensation | Added `v2:` baseline validation, automatic stale file cleanup, and a `Refresh SGP30` button on the web portal |
| Campus Wi-Fi blocked normal MQTT port 1883 | University firewall drops raw TCP 1883 traffic, stopping standard `PubSubClient` connections | Built a custom `WsClientBridge` sending MQTT over encrypted WebSockets (`wss://lab-mqtt.ikmaliman.my:443`) |

## 4.7 Objective Evaluation

Table 4.7 matches all three project objectives from Chapter 1 directly against the test evidence shown in this chapter.

Table 4.7: Objective evaluation matrix

| Project Objective | Verification Evidence in Chapter 4 | Status |
| :--- | :--- | :---: |
| **Objective 1:** Design and develop an IoT smart lab system detecting gas leaks, fire, human presence, temperature, and humidity in real time | Verified breadboard prototype and custom FR-4 Main (81.30 x 132 mm) and Gateway (40 x 68 mm) PCBs (Fig. 4.1); verified ~12 V, ~5.10 V, and ~3.30 V isolated rails (Table 4.1, Fig. 4.2); verified BME280, SGP30, HLK-LD2410C radar, and IR flame sensors live (Table 4.2, Figs. 4.3-4.6) | Achieved |
| **Objective 2:** Implement remote hazard notifications and automated safety responses, including automatic ventilation fan control | Verified all 5 safety states on physical hardware and web dashboard (Table 4.3, Figs. 4.7-4.9); confirmed automatic exhaust fans, fire mist atomizer, Telegram Fleet Hub, FCM push, LWT tracking, and OTA interlock (Figs. 4.16-4.20) | Achieved |
| **Objective 3:** Evaluate system performance and reliability in detection accuracy, response time, and operation under varied lab conditions | Verified State 4 glitch blocking on isolated IR light (Fig. 4.6); confirmed 433 MHz LoRa failover during Wi-Fi loss at -71 dBm (Fig. 4.21); measured 0 s local, 0.5 s Wi-Fi, and 1.0 s LoRa latencies (Table 4.5, Fig. 4.22) | Achieved |

## 4.8 Chapter Summary

All bench, state, cloud, and failover tests confirmed that the prototype meets every design goal with wide safety margins. Power rails stayed steady under full actuator load, all four sensors responded accurately, all five safety states worked cleanly without false alarms, the Azure containers used just 0.32% CPU, and LoRa backup delivered alerts in 1.0 s when Wi-Fi was disconnected. Chapter 5 examines safety, social, patent, copyright, and environmental aspects of the design.

---

# CHAPTER 5: SAFETY, LEGAL, AND SUSTAINABILITY

## 5.1 Health and Safety

Because this project is built for real teaching laboratories handling chemicals and electrical tools, health and safety rules were followed closely during both soldering/testing and normal operation.

For electrical safety, the entire circuit uses low-voltage DC power (~12 V adapter stepped down to ~5.10 V and ~3.30 V). No exposed 240 VAC mains power enters the project box, removing direct shock risks. A physical 15 A toggle switch sits on the 12 V positive line so the whole unit can be shut off immediately, while the isolated AMS1117 3.3 V rail, star ground, and 1000 uF capacitor prevent overheating or random relay chatter. Because the JLCPCB bare boards used leaded HASL surface finish for easier manual through-hole soldering, all assembly was performed in a well-ventilated workspace followed by proper hand washing.

For fire and chemical safety, two automatic locks are coded right into the firmware. In State 3 (Confirmed Fire), the exhaust fans are forced OFF so they do not feed extra oxygen to flames, while the ultrasonic atomizer simulates mist suppression safely without spraying liquid water onto electronics. In addition, `/update` rejects remote OTA firmware updates with HTTP 403 Forbidden during any hazard state (States 1 to 4) so the board cannot reboot mid-emergency. Bench testing used small alcohol vapor swabs and brief supervised flames in line with Malaysia's OSHA 1994 and DOSH USECHH 2000 guidelines [19]. Table 5.1 presents the HIRARC safety assessment.

Table 5.1: HIRARC risk assessment

| Hazard Type | Potential Risk | Initial Risk | Safety Controls Applied | Final Risk |
| :--- | :--- | :---: | :--- | :---: |
| Electrical Power | Short circuit or warm traces during assembly or testing | Medium | Low-voltage 12 V/5 V/3.3 V DC rails, master toggle switch, continuity & multimeter checks, star ground | Low |
| Manual Soldering | Flux fumes, solder burns, or leaded HASL contact | Medium | Ventilated desk, safety glasses, hand washing after soldering, female headers to reduce rework | Low |
| VOC Gas Testing | Breathing concentrated alcohol vapor during SGP30 checks | Medium | Small controlled cotton swab stimulus only, active exhaust fans, open room airflow after testing | Low |
| Flame & Heat Testing | Accidental burns or melted plastic during IR flame tests | High | Short supervised ignition kept away from enclosure, clear desk, fire extinguisher nearby | Low |
| Prototype Misuse | Relying on a student prototype as a certified fire alarm | High | Clear limitation disclaimer; used only as an extra monitoring layer beside certified lab alarms | Low |

## 5.2 Social and Cultural Impact

For laboratory monitoring tools to be welcomed on a Malaysian campus, students and staff must feel comfortable working around them every day. Placing video cameras or facial recognition sensors inside university labs [9] can make users uncomfortable for personal and cultural privacy reasons.

This project avoids cameras completely by using a non-imaging 24 GHz mmWave radar (HLK-LD2410C). The radar reports only whether the room is empty, has movement, or has a still person along with distance in centimeters, recording zero images, faces, or sound. This protects everyone's privacy while still telling emergency staff whether someone might be trapped inside during an alert.

The stakeholder survey (113 respondents) and bilingual Bahasa Melayu and English interview form confirmed strong acceptance. Among surveyed students, 89.6% said automatic gas and fire detection would make them feel safer in the lab, and 88.1% supported installing the system. For laboratory staff, 24/7 phone alerts reduce worry after working hours and help staff catch problems early instead of waiting for manual walkthroughs.

## 5.3 Patent Search

To check existing prior art and verify that this student project does not copy active patented designs, a patent search was run on Google Patents across fire and gas alarm classes `G08B17/10` and `G08B17/12` as well as IoT laboratory monitors. Table 5.2 lists five real patents found during the search and explains how this prototype differs from each one.

Table 5.2: Prior-art patent search

| Patent Number | Patent Title (Country) | Main Patented Idea | Difference in This Project |
| :--- | :--- | :--- | :--- |
| US5691703A [18] | Multi-signature fire detector (USA, Expired) | Combines optical smoke with gas (CO) and temperature checks to cut false alarms | Expired public-domain idea; this project applies 5-state edge logic with fan cut-off and cloud/LoRa alerts |
| US6518574B1 [20] | Fire detector with multiple sensors (USA, Expired) | Compares multiple IR light wavelengths to tell sunlight apart from real flames | Expired; this system uses a cheap single IR module checked against BME280 and SGP30 readings |
| US12087146B2 [21] | Redundant gas detection system (USA, Active) | Industrial dual-channel redundant gas analyzer array to avoid plant shutdowns | Built for heavy dual-channel industrial analyzers; this project uses one SGP30 plus radar and LoRa backup |
| CN203287793U [22] | IoT-based fuel gas safety control system (China, Utility Model) | Wireless fuel-gas detector closing a gas valve or switching a fan | Territorial to China and fuel-gas only; this system handles multi-hazard lab monitoring and cloud analytics |
| CN222635531U [23] | Laboratory environment monitoring terminal (China, Utility Model) | Fixed indoor laboratory monitoring terminal with local display | Territorial utility model; this build uniquely pairs dual custom PCBs, FreeRTOS OTA lock, and a XIAO LoRa node |

This search shows that early multi-sensor false-alarm patents (`US5691703A`, `US6518574B1`) have already expired, while newer active patents (`US12087146B2`, `CN222635531U`) cover different hardware structures or foreign utility jurisdictions. Thus, this academic prototype avoids intellectual property conflict while combining practical low-cost features cleanly.

## 5.4 Copyright and Legal Compliance

Modern IoT builds rely on open-source libraries, cloud containers, and frontend packages, so checking copyright licenses is an important part of engineering ethics. Every third-party library used in this project was checked for proper license compatibility and credit, as shown in Table 5.3.

Table 5.3: Open-source license audit

| Software / Library | License Type | Attribution Requirement | Status |
| :--- | :--- | :--- | :--- |
| FreeRTOS & Espressif `esp32` Core | MIT / Apache-2.0 | Keep copyright notices in project docs | Compliant |
| Adafruit BME280, SGP30 & NeoPixel | BSD / LGPL-3.0 | Keep license headers; standard unmodified imports | Compliant |
| `U8g2`, `MyLD2410`, `LoRa`, `PubSubClient`, `ArduinoJson` | BSD-2-Clause / MIT | Credit authors in repository and report | Compliant |
| Eclipse Mosquitto 2.0 | EPL-2.0 / EDL-1.0 | Official unmodified Docker container | Compliant |
| Node-RED 4.0 & SheetJS (`xlsx`) | Apache-2.0 | Keep Apache notice; official pinned packages | Compliant |
| InfluxDB v2.7 & Chart.js v4 | MIT | Permissive use with attribution | Compliant |
| Custom Firmware, PCBs & Dashboard | Team Original Work | Created by the four UTeM IDP team members | Original |

Two Malaysian laws and regulations were also followed:

- Personal Data Protection Act 2010 (PDPA Malaysia): Because the HLK-LD2410C radar captures zero photos, video, or biometric identities and the public dashboard displays only room readings, no personal student data is stored. Admin access uses Clerk RS256 tokens, secrets stay in `.gitignore`, and live passwords and VM IP addresses were masked out of Figures 4.10 and 4.11.
- MCMC 433 MHz SRD Guidelines: In Malaysia, the 433.05 to 434.79 MHz band is license-exempt for Short-Range Devices (SRDs) under low power and duty-cycle limits. Because LoRa only transmits compact 187-byte emergency packets when campus Wi-Fi drops, radio usage remains minimal and respectful of shared spectrum rules.

## 5.5 Environmental Impact and Standards

To keep the design energy-efficient and reduce electronic waste (PO7), power draw, repairability, and engineering standards were considered from the start.

### 5.5.1 Energy Efficiency and Carbon Footprint

Unlike camera-based lab monitors running Raspberry Pi boards or desktop PCs (40 W to 100 W continuously) [9], this dual-microcontroller setup draws very little power. In normal operation, the Main Node averages about 3.5 W to 4.4 W and the XIAO Gateway draws under 0.6 W, giving roughly 4.1 W to 5.0 W combined.

Using a conservative 5.0 W continuous load over 720 hours per month, monthly electricity usage is:

$$E_{monthly} = 0.005\text{ kW} \times 720\text{ h} = 3.60\text{ kWh/month}$$

At Malaysia's grid emission factor (~0.58 kg CO2e per kWh), both boards together produce only about 2.09 kg CO2e per month. Sending normal data once every 3 minutes instead of every second and running all four cloud services inside one small 1 GiB VM (0.32% CPU) further reduces wasted network and server power.

### 5.5.2 Modularity and E-Waste Reduction

Every sensor, microcontroller, relay, and LoRa board plugs into reusable 2.54 mm female headers on both FR-4 PCBs instead of being soldered directly onto the board. If one gas sensor wears out after a few years, a technician simply unplugs and swaps that single RM 2 to RM 30 module rather than throwing away the entire PCB. The project enclosures also fasten with removable screws for easy servicing.

Because the five-unit prototype PCB batches from JLCPCB used leaded HASL surface finish for easier manual through-hole soldering during student assembly, any retired prototype boards must be disposed of properly through university scheduled e-waste bins under DOE Malaysia Code SW 110 rather than regular trash. For future department production runs, switching the JLCPCB order option to lead-free HASL or ENIG achieves full RoHS compliance alongside the RoHS-compliant sensor modules already used.

### 5.5.3 Engineering Standards Compliance

Table 5.4 summarizes the main safety, RF, software, and environmental standards considered in this project.

Table 5.4: Standards compliance matrix

| Standard / Regulation | Area | Alignment in This Project |
| :--- | :--- | :--- |
| IEC 62368-1 | Low-Voltage Equipment Safety | Uses SELV DC rails (~12 V / ~5.10 V / ~3.30 V) with physical master toggle switch |
| OSHA 1994 & DOSH USECHH 2000 | Malaysian Lab Chemical Safety | Tracks TVOC leaks continuously, activates fans automatically, and locks fans OFF in fire |
| RoHS Directive (2011/65/EU) | Hazardous Substance Control | Digital sensor modules are RoHS-compliant; prototype PCBs used leaded HASL for hand-soldering, with lead-free HASL/ENIG ready for production |
| DOE Malaysia SW 110 / WEEE | E-Waste Management | Socketed pin headers reduce full-board waste; end-of-life PCBs routed to SW 110 recycling |
| ISO 14001 (Principles) | Environmental Stewardship | Low ~3.60 kWh/month power use, 3-minute eco-logging, and lightweight Docker hosting |
| MCMC SRD 433 MHz Class Assignment | Sub-GHz Radio Compliance | Emergency-only, low-duty-cycle 433 MHz LoRa transmissions within Malaysian SRD rules |
| IEEE 802.11 & ISO/IEC 20922 | Wi-Fi & MQTT Standards | Standard 2.4 GHz Wi-Fi and ISO MQTT v3.1.1 over TLS 1.3 WebSockets with ACLs |
| PDPA 2010 (Malaysia) | Privacy & Data Security | Camera-free radar occupancy, Clerk JWT login, `.gitignore` secrets, redacted screenshots |

## 5.6 Chapter Summary

This chapter reviewed low-voltage electrical and soldering safety through a HIRARC matrix, explained how camera-free radar supports campus privacy, compared five verified prior-art patents, audited all open-source licenses alongside PDPA 2010 and MCMC rules, quantified the low 3.60 kWh/month energy use, and clearly addressed leaded-HASL prototype handling versus future RoHS production and SW 110 e-waste disposal. Chapter 6 covers team roles, schedule tracking, and project costing.

---

# CHAPTER 6: PROJECT MANAGEMENT AND COSTING

## 6.1 Organisation Structure

Completing dual custom PCBs, firmware, cloud containers, and a live web dashboard in one semester required clear role assignments and steady weekly coordination. The four-member team was supervised by Profesor Madya Ir. Dr. Fauziyah binti Salehuddin. Figure 6.1 shows the team organisation chart.

![Figure 6.1: Team organisation chart.](figures/generated/diag_org_chart.png)

Each team member handled tasks matching their technical strengths while sharing one clean Git repository (`firmware/`, `backend/`, `frontend/`, and `docs/`) and writing this report together as a team. Table 6.1 lists each member's role, deliverables, and reason for assignment.

Table 6.1: Team roles and justification

| Team Member (Matrix ID) | Assigned Role | Main Deliverables | Reason for Assignment |
| :--- | :--- | :--- | :--- |
| Ikmal Iman bin Mohd Yusof (`B122410306`) | Project Leader, Cloud Backend Engineer & Control Logic Developer | Team scheduling & Git coordination, Azure VM Docker stack, Mosquitto ACL, Node-RED Fleet Hub, InfluxDB v2, Cloudflare Tunnel, 5-state C++ sensor fusion logic & OTA | Strongest experience in Linux servers, Docker networking, C++ control logic, and overall system integration |
| Muhammad Haiqal bin Norazrin (`B122410342`) | Hardware & Embedded Engineer | EasyEDA schematics & dual JLCPCB FR-4 PCBs, isolated 3.3 V & star-ground power layout, PCB soldering, enclosure build, multimeter & sensor bench tests | Strong hands-on skills in circuit design, PCB layout, manual soldering, and hardware debugging |
| Nur Sofiya Shahirah binti Mohd Nor Azli (`B122410360`) | Frontend / UI Developer | Web dashboard responsive layout, live SVG sensor gauges, state banners, actuator badges, safety/sustainability review & report formatting | Strong visual design sense, CSS/HTML layout skills, and thorough documentation discipline |
| Siti Nur Aishah Solehah binti Othman (`B122410349`) | Frontend / UI Developer | Interactive Chart.js compare graphs, historical data table, SheetJS Excel export, Clerk admin UI, FCM push setup & 113-respondent survey analysis | Strong JavaScript frontend skills, charting/data-handling ability, and survey analytics experience |

## 6.2 Project Schedule

Project work ran across 15 academic weeks with overlapping parallel tracks so cloud and web development moved ahead while custom PCBs were being fabricated and assembled. Figure 6.2 presents the Gantt chart comparing planned weeks (shaded gray) against actual work (`X`) across all 11 activities.

![Figure 6.2: Project Gantt chart (Weeks 1 to 15).](figures/generated/diag_gantt_chart.png)

As seen in Figure 6.2, initial supervisor planning finished on time during Weeks 1 to 3, followed by survey and proposal preparation (Weeks 3 to 5) and proposal presentation in Week 6. IoT cloud setup, integration, and sensor calibration were completed early in Weeks 8 and 9, software development wrapped up in Weeks 10 and 11, and field testing continued smoothly across Weeks 8 to 12.

Physical prototype assembly moved from Weeks 6 to 9 to Weeks 12 and 13 to allow thorough custom PCB verification, JLCPCB shipping, and careful manual soldering and enclosure fitting. Because the software and IoT cloud work finished ahead of schedule, final hardware assembly integrated smoothly in time for the INOTEK exhibition in Week 13, report writing in Weeks 13 and 14, and final submission on 30 December 2026 (Week 15). Table 6.2 summarizes the six main milestones.

Table 6.2: Project milestone tracking

| Milestone | Deliverable | Planned Week | Actual Week | Status |
| :---: | :--- | :---: | :---: | :--- |
| M1 | Supervisor planning, survey form, and proposal presentation | Week 6 | Week 6 | On time (Completed) |
| M2 | IoT cloud backend, integration, and sensor calibration | Week 13 | Week 9 | 4 weeks early (Completed) |
| M3 | Firmware and web dashboard software development | Week 13 | Week 11 | 2 weeks early (Completed) |
| M4 | Field testing, data collection, and latency checks | Week 14 | Week 12 | 2 weeks early (Completed) |
| M5 | Custom PCB assembly and INOTEK exhibition demo | Week 13 | Week 13 | On time (Completed) |
| M6 | Final technical report and project submission | Week 15 | Week 15 | On time (30 Dec 2026) |

## 6.3 Bill of Materials

All hardware parts purchased for the Main Node and Gateway Node were logged accurately in Malaysian Ringgit (RM). Tables 6.3 and 6.4 list the actual cost of every item used in the prototype.

Table 6.3: Main Node Bill of Materials

| No. | Component Description | Actual Cost (RM) |
| :-: | :--- | :---: |
| 1 | BME280 Temperature, Humidity, and Pressure Sensor (I2C) | 30.56 |
| 2 | ESP32-S3-N16R8 Dual-Core Microcontroller (38-Pin, USB-C) | 29.98 |
| 3 | SGP30 Digital TVOC and eCO2 Air Quality Sensor (I2C) | 28.83 |
| 4 | HLK-LD2410C 24 GHz mmWave Radar Sensor | 21.52 |
| 5 | LoRa SX1278 (Ra-02, 433 MHz) RF Module | 18.02 |
| 6 | 12 V DC Regulated Power Adapter | 13.65 |
| 7 | 2x 5 V DC Exhaust Fans | 12.32 |
| 8 | Main Node Enclosure Casing | 11.90 |
| 9 | 1.3-inch SH1106 I2C OLED Display | 9.05 |
| 10 | Custom Main Node Two-Layer FR-4 PCB (81.30 mm x 132 mm, JLCPCB) | 7.70 |
| 11 | Variety Capacitors (1000 uF, Ceramic, Tantalum) & Resistors | 7.00 |
| 12 | 5 V Ultrasonic Atomizer / Misting Module | 6.74 |
| 13 | Latching SPST Toggle Switch | 4.90 |
| 14 | LM2596S Buck Converter | 3.99 |
| 15 | 2-Channel 5 V Relay Module | 3.99 |
| 16 | 433 MHz LoRa Antenna | 3.47 |
| 17 | Active Buzzer Module | 2.50 |
| 18 | WS2812B RGB LED Module | 2.32 |
| 19 | Screws, Female Pin Headers, Terminal Blocks & PCB Standoffs | 2.00 |
| 20 | IR Flame Sensor Module | 1.67 |
| 21 | AMS1117-3.3V Linear Regulator Module | 1.16 |
| | **Main Node Subtotal** | **RM 223.27** |

Table 6.4: Gateway Node Bill of Materials

| No. | Component Description | Actual Cost (RM) |
| :-: | :--- | :---: |
| 1 | Seeed Studio XIAO ESP32C3 (with U.FL Wi-Fi Antenna) | 39.95 |
| 2 | LoRa SX1278 (Ra-02, 433 MHz) RF Module | 18.02 |
| 3 | Gateway Enclosure Casing | 4.90 |
| 4 | 433 MHz LoRa Antenna | 3.47 |
| 5 | Variety Decoupling Capacitors (10 uF, 100 nF) | 3.40 |
| 6 | Custom Gateway Node Two-Layer FR-4 PCB (40 mm x 68 mm, JLCPCB) | 3.40 |
| 7 | 22 uF Low-ESR Tantalum Capacitor | 3.09 |
| 8 | AMS1117-3.3V Linear Regulator Module | 1.16 |
| 9 | Screws, Female Pin Headers & PCB Standoffs | 1.00 |
| | **Gateway Node Subtotal** | **RM 78.39** |

Adding the Main Node (RM 223.27) and Gateway Node (RM 78.39) gives a total hardware cost of RM 301.66.

## 6.4 Budget Monitoring and Operating Cost

Good financial management means tracking actual spending against the planned budget and checking ongoing running costs (PO11). At the start of the semester, the team set a hardware budget limit of RM 350.00, including a RM 30.00 spare-parts reserve. Table 6.5 compares planned allocations against actual tracked spending.

Table 6.5: Budget variance analysis

| Cost Category | Planned Budget (RM) | Actual Spent (RM) | Variance (RM) | Variance (%) | Tracking Note |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Main Node Controller, Sensors & RF | 150.00 | 146.97 | -3.03 | -2.02% | Genuine digital I2C and radar modules within estimate |
| Main Node Actuators, Power & Parts | 65.00 | 54.70 | -10.30 | -15.85% | Saved via bundled capacitor kit and compact 5 V fans |
| Gateway Node Controller, RF & Power | 70.00 | 69.09 | -0.91 | -1.30% | Upgraded to Seeed XIAO ESP32C3 inside budget |
| Custom PCBs, Enclosures & Hardware | 35.00 | 30.90 | -4.10 | -11.71% | Both JLCPCB FR-4 boards totaled only RM 11.10 (unit share) |
| Contingency / Replacement Reserve | 30.00 | 0.00 | -30.00 | -100.00% | Zero burnt parts thanks to multimeter checks first |
| **Total Hardware Cost** | **RM 350.00** | **RM 301.66** | **-RM 48.34** | **-13.81%** | **Finished RM 48.34 under planned budget** |

Three simple money-saving habits kept the project 13.81% under budget. Checking rail voltages with a multimeter before plugging in the ESP32-S3, XIAO, BME280, and SGP30 prevented burnt chips, saving the entire RM 30.00 contingency reserve. Buying bulk passive capacitor kits and ordering compact JLCPCB boards (five bare units per design) kept board unit cost down to RM 11.10 combined, leaving room to upgrade to the more reliable Seeed Studio XIAO ESP32C3. Using female pin headers also prevents costly full-board replacements later.

### 6.4.1 Operating Cost Estimate

To check whether a university department can afford to keep the system running year-round, Table 6.6 estimates the monthly and 3-year running costs.

Table 6.6: Operating cost estimate

| Running Cost Item | Hosting Tier / Usage Basis | Monthly Cost (RM) | Yearly Cost (RM) | Notes |
| :--- | :--- | :---: | :---: | :--- |
| Azure Cloud VM (`B2ats_v2`) | Azure for Students / Academic Tier | 0.00 | 0.00 | Runs at 0.32% CPU; can move to campus Linux PC later |
| Cloudflare, Netlify, Clerk, FCM & Telegram | Free / Student Tiers | 0.00 | 0.00 | Zero monthly fees at university laboratory volume |
| Continuous Electricity Draw | ~5.0 W total (3.60 kWh/mo @ ~RM 0.57/kWh) | ~2.05 | ~24.60 | Very small electricity overhead per room |
| **Total Running Cost** | **Cloud + Dual-Node Power** | **~RM 2.05 / mo** | **~RM 24.60 / yr** | **Estimated 3-Year Total Cost: ~RM 375.46 per lab** |

In the stakeholder survey (Section 3.2, Staff Q13), 84.8% of university staff wanted a single-lab monitoring setup under RM 1,000, and 37.0% specifically wanted one under RM 500. At RM 301.66 to build and roughly RM 375.46 total over 3 years (compared with commercial industrial monitoring units often exceeding RM 1,500 to RM 5,000), this system fits university budgets comfortably.

## 6.5 Chapter Summary

This chapter outlined the team structure and task split, tracked planned versus actual weeks on the 15-week Gantt chart, listed the itemized RM 301.66 Bill of Materials, and showed disciplined budget tracking that finished RM 48.34 (13.81%) under budget with minimal running costs. Chapter 7 concludes the report and suggests future upgrades.

---

# CHAPTER 7: CONCLUSION AND FUTURE WORK

## 7.1 Conclusion

This project successfully designed, built, programmed, and tested an IoT-based Smart Laboratory Safety Monitoring System made for university teaching laboratories. Compared with basic local buzzers or Wi-Fi-only prototypes, this build brings together two custom JLCPCB FR-4 circuit boards, isolated 3.3 V power distribution, dual-core real-time safety control, automatic 433 MHz LoRa radio backup, and a secure Docker cloud dashboard at low cost.

Specifically, the Main Node (81.30 mm x 132 mm FR-4 PCB with ESP32-S3-N16R8) and Gateway Node (40 mm x 68 mm FR-4 PCB with Seeed Studio XIAO ESP32C3) work together with BME280, SGP30, HLK-LD2410C 24 GHz radar, and IR flame sensors. Core 1 runs five-state sensor fusion directly on the board, while the Azure Docker server (Mosquitto, Node-RED, InfluxDB v2, and Cloudflare Tunnel) drives the live Netlify dashboard, Excel exports, Clerk admin management, browser FCM alerts, and the shared Telegram Fleet Bot.

## 7.2 Objective Achievement

All three project objectives from Chapter 1 were achieved and backed by measured results in Chapter 4:

1. Real-Time Multi-Hazard and Environmental Monitoring (Achieved): The dual-node custom PCB prototype detects gas leaks (SGP30), fire incidents (IR flame), human presence (`none`, `moving`, `stationary` with distance via HLK-LD2410C radar), and live temperature and humidity (BME280), running on steady regulated rails (~12 V, ~5.10 V, and ~3.30 V isolated 3.3 V rail) for RM 301.66 total.
2. Remote Hazard Notifications and Automated Safety Responses (Achieved): All five safety states worked cleanly on Core 1 to activate exhaust fans, fire mist suppression (forcing fans OFF in State 3), RGB LEDs, and buzzer alarms while updating the live web dashboard, Telegram Fleet Hub, and Chrome FCM push alerts in real time.
3. System Performance and Reliability Evaluation (Achieved): Isolated optical flame triggers were blocked cleanly into State 4 (Sensor Glitch); turning off Wi-Fi triggered automatic 433 MHz LoRa fallback to the XIAO Gateway at -71 dBm RSSI; and response delays measured 0 s for local actuators, 0.5 s over Wi-Fi, and 1.0 s over LoRa backup, easily beating the 5.0 s target.

## 7.3 System Advantages

The finished prototype gives academic labs five practical advantages:

- Works Without Internet: Core 1 C++ logic switches fans, mist suppression, LEDs, and buzzers in 0 s even when Wi-Fi or cloud servers go offline.
- Blocks False Alarms: Cross-checking the IR flame sensor against temperature and VOC gas catches stray light or wiring faults in State 4 instead of triggering false evacuations.
- Privacy-Friendly Presence Context: The 24 GHz mmWave radar tells responders if a still or fainted person is inside the room along with distance in centimeters, without using any cameras.
- Easy Multi-Room Expansion: Shared `esp32_fleet` MQTT credentials, one centralized Telegram Bot, and automatic device discovery in the Admin dashboard let labs add new rooms with minimal setup.
- Student-Friendly Low Cost: At RM 301.66 hardware cost and ~RM 2.05/month electricity, the whole system stays comfortably inside the under-RM-500 range preferred by surveyed university staff.

## 7.4 Limitations

Four practical limits remain due to academic time, budget, and demonstration safety rules:

- Not a Certified Fire Alarm: As a university prototype, the unit does not carry UL 217 or EN 54 certification and only supports existing campus fire systems.
- General TVOC vs. Specific Gas Reading: The SGP30 measures broad VOC/eCO2 changes rather than naming specific gases like carbon monoxide or ammonia.
- No Built-In Battery Backup Yet: While the Gateway runs on a separate power circuit, adding a battery UPS circuit to the Main Node was left for future improvement.
- One-Way LoRa Backup: The 433 MHz LoRa link only sends emergency data outbound during Wi-Fi failure and does not handle OTA updates or two-way commands.

## 7.5 Future Work

To grow this prototype into a full campus-ready safety platform and follow current technology trends (PO12), five upgrades are recommended:

1. Edge AI (TinyML) on ESP32-S3: The ESP32-S3 supports lightweight machine learning models (such as TensorFlow Lite Micro or Edge Impulse). Training a small TinyML model on saved InfluxDB gas and heat curves could spot slow solvent leaks or sensor aging drift earlier than fixed thresholds.
2. Industrial Electrochemical and NDIR Gas Sensors: Upgrading to calibrated NDIR CO2 sensors and targeted electrochemical modules (CO, NH3, H2S, or Cl2) would allow exact ppm safety tracking in specialized chemistry labs.
3. Campus-Wide LoRaWAN or Matter/Thread Mesh: Upgrading the point-to-point 433 MHz LoRa backup to a campus LoRaWAN network (such as ChirpStack) or Matter-over-Thread smart building mesh would cover multiple floors and buildings with standardized encryption and two-way control.
4. 3D Digital Twin Lab Map: Adding an interactive 3D floor plan (using Three.js/WebGL) to the Netlify dashboard linked with live radar distances would let security officers see the exact workbench and occupant location during an emergency.
5. Hardware Security Chip, Lead-Free Production PCB, and LiFePO4 UPS: Adding a hardware security element (such as ATECC608B) for mutual TLS authentication, ordering future JLCPCB production runs with lead-free HASL or ENIG finish for full RoHS compliance, and integrating a LiFePO4 battery UPS would keep monitoring active even during complete building blackouts.

---

# REFERENCES

[1] World Health Organization, *WHO Guidelines for Indoor Air Quality: Selected Pollutants*, Copenhagen, Denmark: WHO Regional Office for Europe, 2010.

[2] A. M. Naing, D. Z. Al-Hamid, and A. Singh, "An Integrated IoT-Based Multi-Sensor Framework for Real-Time Indoor Environment and Safety Monitoring," *Sensors*, vol. 26, no. 12, p. 3702, Jun. 2026, doi: 10.3390/s26123702.

[3] A. Medina-Perez, D. Sanchez-Rodriguez, and I. Alonso-Gonzalez, "An Internet of Thing Architecture Based on Message Queuing Telemetry Transport Protocol and Node-RED: A Case Study for Monitoring Radon Gas," *Smart Cities*, vol. 4, no. 2, pp. 803-818, May 2021, doi: 10.3390/smartcities4020041.

[4] A. Safi, Z. Ahmad, A. I. Jehangiri, R. Latip, S. K. u. Zaman, M. A. Khan, and R. M. Ghoniem, "A Fault Tolerant Surveillance System for Fire Detection and Prevention Using LoRaWAN in Smart Buildings," *Sensors*, vol. 22, no. 21, p. 8411, Nov. 2022, doi: 10.3390/s22218411.

[5] D. Tamang, A. Pozzebon, L. Parri, A. Fort, and A. Abrardo, "Designing a Reliable and Low-Latency LoRaWAN Solution for Environmental Monitoring in Factories at Major Accident Risk," *Sensors*, vol. 22, no. 6, p. 2372, Mar. 2022, doi: 10.3390/s22062372.

[6] E. Maltezos, K. Petousakis, A. Dadoukis, L. Karagiannidis, E. Ouzounoglou, M. Krommyda, G. Hadjipavlis, and A. Amditis, "A Smart Building Fire and Gas Leakage Alert System with Edge Computing and NG112 Emergency Call Capabilities," *Information*, vol. 13, no. 4, p. 164, Mar. 2022, doi: 10.3390/info13040164.

[7] H. Alqourabah, A. Muneer, and S. M. Fati, "A smart fire detection system using IoT technology with automatic water sprinkler," *International Journal of Electrical and Computer Engineering*, vol. 11, no. 4, pp. 2994-3002, Aug. 2021, doi: 10.11591/ijece.v11i4.pp2994-3002.

[8] F. Saeed, A. Paul, A. Rehman, W. H. Hong, and H. Seo, "IoT-based intelligent modeling of smart home environment for fire prevention and safety," *Journal of Sensor and Actuator Networks*, vol. 7, no. 1, p. 11, Mar. 2018, doi: 10.3390/jsan7010011.

[9] H. Qin, C. Jin, T. Zhou, and W. Zhou, "A LoRa-Based Multi-Node System for Laboratory Safety Monitoring and Intelligent Early-Warning: Towards Multi-Source Sensing and Heterogeneous Networks," *Sensors*, vol. 25, no. 21, p. 6516, Oct. 2025, doi: 10.3390/s25216516.

[10] T. Qiu, Y. Yan, and G. Lu, "An autoadaptive edge-detection algorithm for flame and fire image processing," *IEEE Transactions on Instrumentation and Measurement*, vol. 61, no. 5, pp. 1486-1493, May 2012.

[11] A. Zanella, N. Bui, A. Castellani, L. Vangelista, and M. Zorzi, "Internet of Things for smart cities," *IEEE Internet of Things Journal*, vol. 1, no. 1, pp. 22-32, Feb. 2014.

[12] OASIS Standard, "MQTT Version 3.1.1," ISO/IEC 20922:2016 Information Technology Standard, 2016.

[13] Bosch Sensortec, *BME280 Combined Humidity and Pressure Sensor Datasheet*, Rev. 1.23, Bosch Sensortec GmbH, Reutlingen, Germany, 2022.

[14] Sensirion AG, *Datasheet SGP30: Indoor Air Quality Sensor for TVOC and CO2eq Measurements*, Version 1.0, Staefa, Switzerland, May 2020.

[15] Hi-Link Electronics, *HLK-LD2410C 24 GHz Human Presence Sensing mmWave Radar Module Manual*, Shenzhen, China, 2023.

[16] Espressif Systems, *ESP32-S3 Series Datasheet*, Version 1.6, Shanghai, China, 2024.

[17] Seeed Studio, *Seeed Studio XIAO ESP32C3 Hardware Overview and Technical Specification*, Shenzhen, China, 2024.

[18] R. J. Roby, D. T. Gottuk, and C. L. Beyler, "Multi-signature fire detector," U.S. Patent 5 691 703 A, Nov. 25, 1997.

[19] Department of Occupational Safety and Health (DOSH) Malaysia, *Occupational Safety and Health (Use and Standards of Exposure of Chemicals Hazardous to Health) Regulations 2000 (USECHH)*, Ministry of Human Resources, Putrajaya, Malaysia, 2000.

[20] D. A. Castleman, "Fire detector with multiple sensors," U.S. Patent 6 518 574 B1, Feb. 11, 2003.

[21] M. S. Harrison, A. D. McBee, D. D. Loposser, M. E. Bowling, and N. J. Smith, "Redundant gas detection system," U.S. Patent 12 087 146 B2, Sep. 10, 2024.

[22] S. Ouyang, L. Ni, S. Cao, and S. Fan, "IoT-based fuel gas safety control system," China Patent CN203287793U, Nov. 13, 2013.

[23] Y. Ma, J. Wu, et al., "Laboratory environment monitoring terminal," China Patent CN222635531U, Mar. 18, 2025.

---

# APPENDIX A: CUSTOM PCB COMPONENT REFERENCE

This appendix lists the through-hole (THT) footprints and LCSC component references used to hand-solder both custom two-layer FR-4 PCBs ordered from JLCPCB (Main Node `81.30 mm x 132 mm` and Gateway Node `40 mm x 68 mm`, 1.6 mm thickness, 1 oz copper, green solder mask, white top silkscreen, leaded HASL finish, 5 bare units per design).

Table A.1: Custom PCB footprint BOM

| Board | Designator | Component Description | Footprint | LCSC Part # | Qty |
| :--- | :--- | :--- | :--- | :--- | :-: |
| Main Node | `J_DC_IN` | DC-005 3-Pin 5.5x2.1 mm Edge Barrel Jack (12 V Input) | `DC005_3PIN_EDGE` | `C319134` | 1 |
| Main Node | `J_12V_BUCK`, `J_5V_MAIN_IN`, `J_5V_AMS_IN`, `J_LOAD_5V` | KF301-5.0-2P Screw Terminals (Power Rails & Switched Load) | `KF301_2P_508` | `C474881` | 4 |
| Main Node | `C1`, `C2` | 10 uF 25 V Radial & 0.1 uF Ceramic (AMS1117 5 V Input Filter) | `CAP_RAD_5MM / DISC` | `C2833335 / C107135` | 2 |
| Main Node | `C3`, `C4` | 22 uF 16 V Tantalum & 0.1 uF Ceramic (AMS1117 3.3 V Output) | `CAP_RAD_5MM / DISC` | `C164151 / C107135` | 2 |
| Main Node | `C5`, `R1` | 1000 uF 25 V Electrolytic Bulk Cap & 330 Ohm 1/4 W Resistor (WS2812B) | `CAP_ELEC_10MM / AXIAL` | `C503217 / C433729` | 2 |
| Main Node | `U1_L`, `U1_R` | 1x22P 2.54 mm Female Headers (ESP32-S3 Official 25.4 mm + Alt) | `HDR_1X22` | `C7499337` | 2 |
| Main Node | `U_LORA_J1`, `U_LORA_J2` | 1x8P 2.54 mm Female Headers (LoRa SX1278 Top & Bottom Rows) | `HDR_1X8` | `C27438` | 2 |
| Main Node | `J_BME280`, `J_SGP30`, `J_OLED_VCC`, `J_RADAR` | Sensor & OLED Female Headers (1x6P, 1x4P, 1x4P, 1x5P) | `HDR_1X6 / 1X4 / 1X5` | `C2718490 / 488 / 489` | 4 |
| Main Node | `J_AMS`, `J_LED`, `J_FLAME`, `J_BUZZER`, `J_RELAY` | Regulator, Actuator & Trigger Headers (4x 1x3P, 1x 1x4P) | `HDR_1X3 / 1X4` | `C2718487 / C2718488` | 5 |
| Gateway Node | `U_XIAO_L`, `U_XIAO_R` | 1x7P 2.54 mm Female Headers (Seeed XIAO ESP32C3 D0-D10) | `HDR_1X7` | `C2718491` | 2 |
| Gateway Node | `C1_GW` to `C4_GW` | 10 uF, 0.1 uF (In) & 22 uF Tantalum, 0.1 uF (Out) Decoupling Caps | `CAP_RAD / DISC` | `C2833335 / C164151 / C107135` | 4 |
| Gateway Node | `J_GW_AMS`, `U_GW_LORA_J1/J2` | 1x3P AMS1117 Header & 2x 1x8P LoRa SX1278 Headers | `HDR_1X3 / 1X8` | `C2718487 / C27438` | 3 |

---

# APPENDIX B: CORE FIRMWARE EXCERPTS

This appendix shows key verified excerpts from the ESP32-S3 Main Node firmware (`main_node.ino`, v2.0), including the five-state safety enum, the Sensirion Magnus humidity compensation helper, and the safe flash-write flame ISR guard.

```cpp
// Verified Five-State Safety Enumeration (firmware/main_node/main_node.ino)
enum SafetyState : uint8_t {
  STATE_NORMAL    = 0, // TVOC <= 500 && Flame == 0
  STATE_WARNING   = 1, // Minor Chemical Leak: 500 < TVOC <= 1500 && Flame == 0
  STATE_CRITICAL  = 2, // Severe Toxic Leak: TVOC > 1500 && Flame == 0
  STATE_EMERGENCY = 3, // Confirmed Fire: Flame == 1 && (Temp >= 45C || TVOC >= 500 || rapid rise)
  STATE_GLITCH    = 4  // Sensor Glitch: Flame == 1 && Temp < 45C && TVOC < 500
};

// Sensirion Magnus Formula for Live SGP30 Absolute Humidity Compensation [mg/m^3]
uint32_t getAbsoluteHumidity(float temperature, float humidity) {
  const float absoluteHumidity =
      216.7f * ((humidity / 100.0f) * 6.112f *
                exp((17.62f * temperature) / (243.12f + temperature)) /
                (273.15f + temperature));
  return static_cast<uint32_t>(1000.0f * absoluteHumidity);
}

// Safe LittleFS Flash Write Guard (Detaches Flame ISR to Prevent Watchdog Fault)
void removeSgpBaselineFile() {
  detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
  if (LittleFS.exists("/baseline.txt")) {
    LittleFS.remove("/baseline.txt");
  }
  attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
}
```

---

# APPENDIX C: SURVEY INSTRUMENT SUMMARY

To check real laboratory safety needs from both staff and students, two matching forms were used: an online questionnaire (113 total replies: 67 students and 46 staff) and a bilingual (Bahasa Melayu and English) interview sheet for university laboratory assistants (`docs/lab_assistant_interview_survey.md`). Table C.1 summarizes the six sections of the interview sheet.

Table C.1: Laboratory interview questionnaire structure

| Section | Topic | Linked Problem / Objective | Key Questions Covered |
| :---: | :--- | :--- | :--- |
| A | Lab Background & Daily Routine | Context & Scope | Main room hazards (LPG, volatile chemicals, electrical) and empty hours |
| B | Current Safety & Detection | Problem Statement 1 | Manual senses vs. fixed alarms, past near-misses, confidence catching silent leaks |
| C | Manual Checks & Off-Hours Delays | Problem Statement 2 | Inspection frequency, after-hours alert gaps, delay before discovery |
| D | Temperature & Humidity Control | Problem Statement 3 | Heat/humidity equipment risks, manual vs. automatic fan habits, preferred limits |
| E | IoT Alerts & Automation Feedback | Objectives 1 & 2 | Preferred alert channels (Telegram, Web Push), usefulness of human radar, manual override |
| F | Performance & Cost Concerns | Objective 3 & PO11 | Acceptable alert delay (< 5 s), Wi-Fi outage risk, false-alarm fear, maintenance cost |
