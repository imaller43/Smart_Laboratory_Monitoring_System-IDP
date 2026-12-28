<!-- METADATA
TITLE: IoT-BASED SMART LABORATORY SAFETY MONITORING SYSTEM
COURSE: BERN3863 INTEGRATED DESIGN PROJECT (IDP)
PROGRAMME: Bachelor of Computer Engineering Technology (Computer Systems) with Honours (BERR)
FACULTY: Fakulti Teknologi dan Kejuruteraan Elektronik dan Komputer (FTKEK)
UNIVERSITY: Universiti Teknikal Malaysia Melaka (UTeM)
SESSION: 2026/2027 - Semester 1
SUPERVISOR: Ts. Dr. Mohd Azlishah bin Othman
SUBMISSION_DATE: 30 December 2026
-->

# ABSTRACT

Academic and research laboratories handle volatile solvents, flammable gases, and sensitive electrical equipment on a daily basis. Many university laboratories still rely on periodic manual inspections or standalone smoke alarms that only sound locally. These conventional methods cannot alert laboratory staff during unattended hours and often produce false alarms when a single sensor malfunctions.

To address these safety gaps, this project designs, builds, and validates an IoT-based Smart Laboratory Safety Monitoring System using a dual-node hardware architecture and a decoupled cloud platform. The Main Node is built around an ESP32-S3-N16R8 microcontroller mounted on a custom 82 mm by 142 mm printed circuit board (PCB). It integrates a BME280 climate sensor, an SGP30 air quality sensor, an HLK-LD2410C 24 GHz millimeter-wave (mmWave) radar, and an infrared (IR) flame sensor. Local safety outputs include a 1.3-inch OLED display, a WS2812B addressable LED strip, an active buzzer, dual 5 V exhaust fans, and an ultrasonic atomizer that simulates fire mist suppression.

The firmware runs on Dual-Core FreeRTOS to separate safety execution from network tasks. Core 1 runs a deterministic five-state sensor fusion algorithm (Normal, Warning, Critical, Emergency Fire, and Sensor Glitch) that controls all local actuators immediately without requiring internet access. Core 0 manages an embedded three-tab LittleFS admin portal, secure WebSocket MQTT publishing, remote Over-The-Air (OTA) updates with a safety interlock, and a 433 MHz LoRa radio fallback. When primary laboratory Wi-Fi fails, emergency packets transmit via LoRa SX1278 to an independent Gateway Node built with a Seeed Studio XIAO ESP32C3 on a custom 40 mm by 68 mm PCB.

On the cloud side, a Dockerized Microsoft Azure Linux virtual machine hosts Eclipse Mosquitto, Node-RED, InfluxDB v2, and a Cloudflare Zero Trust Tunnel. Node-RED operates a centralized Fleet Telegram Hub, triggers Firebase Cloud Messaging (FCM) browser push alerts, and serves data to a live web dashboard hosted on Netlify with Clerk administrator authentication.

A stakeholder survey involving 113 university respondents (67 students and 46 staff) confirmed strong demand, with 84.8% of staff citing unattended hazard detection issues and Wi-Fi outage risks. Hardware testing verified stable regulated power rails (12.74 V input, 5.12 V buck output, and 3.30 V isolated LoRa rail) and accurate classification across all five safety states, including reliable false-alarm rejection in State 4. Measured response times achieved instantaneous local actuation (0 s), 0.5 s Wi-Fi cloud alerting, and 1.0 s LoRa fallback alerting at -71 dBm signal strength, far outperforming the 5.0 s design target. The entire dual-node hardware prototype cost RM 301.66, finishing RM 48.34 (13.81%) below the RM 350.00 project budget while incurring zero monthly cloud hosting fees.

---

# CHAPTER 1: PROJECT INTRODUCTION

## 1.1 Background of Study

University engineering and science laboratories support daily teaching, practical training, and technical research. These spaces routinely contain flammable chemicals, soldering fumes, heating instruments, and high-power electrical equipment. Because multiple hazards coexist in enclosed rooms, an unnoticed gas leak, sudden electrical spark, or prolonged overheating event can quickly escalate into property damage or serious injury.

In many academic institutions, laboratory safety still relies heavily on human supervision and traditional standalone detectors. Laboratory assistants check rooms during working hours, while conventional smoke or heat alarms only emit a local sound when triggered. Once staff and students leave during lunch breaks, evenings, weekends, or semester holidays, the laboratory often remains completely unmonitored from a remote perspective.

Advances in Internet of Things (IoT) engineering offer a practical path toward continuous, automated laboratory safety. Modern microcontrollers, digital environmental sensors, and lightweight cloud messaging protocols allow real-time data collection and instant mobile notifications at low cost. Recent studies confirm that multi-sensor IoT systems can track indoor air quality, combustible gases, and fire risks effectively when paired with structured data pipelines [1], [2], [3].

However, standard IoT monitoring prototypes still suffer from three well-known operational weaknesses. First, relying on a single sensor often causes nuisance alarms from dust, ambient infrared light, or sensor drift. Second, many prototypes rely completely on cloud servers and Wi-Fi networks, leaving the room unprotected if the internet connection drops during an emergency. Third, camera-based occupancy systems raise privacy concerns and require costly processing hardware [10].

To overcome these shortcomings, this Integrated Design Project (IDP) develops a low-cost, privacy-preserving Smart Laboratory Safety Monitoring System. The system combines multi-sensor fusion on a dual-core ESP32-S3 microcontroller, deterministic local actuator control, a 433 MHz LoRa radio backup gateway, and a secure cloud dashboard with instant Telegram and web push alerts.

## 1.2 Problem Statement

To define the engineering challenge clearly for both general readers and technical evaluators, the problem is structured across three connected levels: the general problem, the operational bridging problem, and the specific technical problem.

At the general level, academic laboratories face ongoing risks of chemical fume accumulation, thermal overheating, and sudden fires. Conventional safety routines depend mostly on physical walkthroughs by staff and basic local buzzers. When a hazard starts outside working hours or inside an unoccupied room, nobody hears the local alarm, and help arrives too late to prevent major equipment loss or danger to nearby occupants.

At the bridging level, existing basic IoT prototypes fail to earn full operational trust from laboratory managers. A stakeholder survey conducted for this project among 46 university staff revealed that 84.8% struggle to detect unsafe conditions when laboratories are unattended, and 84.8% worry that campus Wi-Fi outages will disable wireless monitoring systems. Furthermore, 60.9% expressed concern over sensor inaccuracy and false alarms, while 82.6% highlighted installation and maintenance costs as moderate or major barriers.

At the technical level, single-sensor threshold architectures cannot differentiate between a true combustion event, a volatile chemical leak, and an isolated sensor fault. Triggering an exhaust fan during a confirmed fire introduces fresh oxygen and worsens combustion, whereas triggering water mist during a purely toxic gas leak is ineffective. In addition, running sensor polling, actuator control, Wi-Fi networking, and cloud alert TLS connections inside a single sequential loop causes blocking delays, memory exhaustion, and total remote alert failure whenever primary Wi-Fi disconnects.

Therefore, an engineering solution is required that executes multi-sensor fusion and fail-safe actuation deterministically at the edge, maintains radio alert continuity over LoRa during Wi-Fi outages, protects occupant privacy through non-imaging radar sensing, and operates securely within a low institutional budget.

## 1.3 Project Aim and Objectives

The main aim of this project is to design, develop, and validate a reliable, low-cost IoT-based Smart Laboratory Safety Monitoring System capable of real-time environmental monitoring, false-alarm-resistant local emergency actuation, and resilient remote alerting over both Wi-Fi and LoRa fallback links.

To achieve this aim in a specific and measurable manner, three core objectives were established:

1. To design and fabricate a dual-node hardware prototype using an ESP32-S3-N16R8 Main Node and a Seeed Studio XIAO ESP32C3 LoRa Gateway Node on custom printed circuit boards (PCBs), integrating digital climate, air quality, non-imaging millimeter-wave radar, and optical flame sensors with multi-rail power isolation.
2. To develop dual-core FreeRTOS firmware implementing a five-state sensor fusion logic matrix for immediate network-independent local mitigation, alongside a decoupled cloud backend (Eclipse Mosquitto, Node-RED, InfluxDB v2, Cloudflare Tunnel) and a live Netlify web dashboard with centralized Telegram and browser push notifications.
3. To validate the complete system experimentally across power rail stability, individual sensor responses, all five safety states, Wi-Fi and 433 MHz LoRa failover reliability, and end-to-end alert latency against a target response threshold of under 5.0 seconds.

## 1.4 Project Scope and Limitations

Defining clear project boundaries ensures that hardware design, software engineering, and experimental testing remain realistic and directly aligned with the methodology.

### 1.4.1 In-Scope Deliverables

The scope of this project covers five interconnected engineering domains:

- **Hardware and Custom PCB Fabrication:** Design, soldering, and integration of a custom 82 mm by 142 mm Main Node PCB (ESP32-S3-N16R8, BME280, SGP30, HLK-LD2410C radar, IR flame sensor, SH1106 OLED, WS2812B LED, active buzzer, 2-channel 5 V relay, dual exhaust fans, ultrasonic atomizer, and LoRa SX1278) and a custom 40 mm by 68 mm Gateway Node PCB (Seeed Studio XIAO ESP32C3 and LoRa SX1278).
- **Embedded Dual-Core Firmware:** Development of C++ FreeRTOS firmware featuring interrupt-driven flame sensing, five-state sensor fusion, dynamic publishing intervals, an embedded three-tab LittleFS administration portal, and remote GitHub Over-The-Air (OTA) updates protected by a normal-state safety interlock.
- **Resilient Communication Pipeline:** Implementation of primary secure WebSocket MQTT (WSS) communication over Wi-Fi paired with automatic 433 MHz LoRa peer-to-peer failover when Wi-Fi disconnects.
- **Cloud Microservices and Web Dashboard:** Deployment of Dockerized Mosquitto, Node-RED, InfluxDB v2, and Cloudflare Zero Trust Tunnel on a Microsoft Azure Linux virtual machine, connected to a centralized Fleet Telegram Hub, Firebase Cloud Messaging (FCM) push notifications, and a Netlify web dashboard with Clerk role-based authentication and Excel export.
- **Experimental Validation:** Controlled bench and diorama testing of regulated power rails, individual sensor stimuli, all five hazard states, remote dashboard/Telegram/FCM alerting, and Wi-Fi-disabled LoRa fallback.

### 1.4.2 Project Limitations and Constraints

To maintain engineering honesty and laboratory safety, several practical boundaries apply to this prototype:

- **Proof-of-Concept Classification:** The prototype is an engineering demonstration unit for academic evaluation and is not certified to commercial life-safety standards such as UL 217 or EN 54. It supplements, rather than replaces, mandatory institutional fire alarms and fume hoods.
- **Simulated Fire Suppression:** Fire suppression is represented safely using a 5 V ultrasonic water mist atomizer and 5 V DC exhaust fans inside a compact laboratory model rather than high-pressure building sprinklers or industrial HVAC motors.
- **Gas Sensor Selectivity:** The SGP30 metal-oxide sensor measures broad Total Volatile Organic Compounds (TVOC) and equivalent carbon dioxide (eCO2) rather than identifying specific individual chemical species such as hydrogen sulfide or carbon monoxide.
- **Unidirectional LoRa Fallback:** The 433 MHz LoRa fallback link is designed specifically for compact emergency telemetry delivery (under 255 bytes per packet) from the Main Node to the Gateway Node during Wi-Fi outages; administrative OTA updates and interactive commands operate over primary Wi-Fi.

## 1.5 Significance of the Project

This project delivers practical value to three main stakeholder groups within universities and technical training institutes.

For laboratory assistants and safety officers, the system eliminates blind spots outside working hours. Instant Telegram and browser push notifications provide real-time temperature, air quality, flame status, and human occupancy distance, allowing responders to assess danger before entering a room.

For students and researchers working inside laboratories, immediate local warnings through color-coded LEDs, audible buzzers, OLED status prompts, and automated ventilation reduce exposure to harmful chemical fumes. Because human occupancy is tracked using non-imaging 24 GHz radar rather than cameras, occupant privacy is fully preserved.

For institutional facility managers, the total hardware build cost of RM 301.66 and zero monthly cloud hosting cost demonstrate that multi-layered safety telemetry and radio redundancy can be deployed affordably across multiple university laboratories without expensive proprietary vendor contracts.

## 1.6 Report Organisation

This technical report is organised into seven chapters followed by references and appendices. Chapter 1 introduces the background, three-tier problem statement, aim, objectives, scope, and significance of the project.

Chapter 2 presents the literature review, covering sensing physics, IoT communication protocols, a critical evaluation of six recent peer-reviewed studies, and a unified comparison matrix identifying the research gap.

Chapter 3 details the seven-phase engineering methodology, stakeholder survey findings, hardware component selection, quantitative circuit calculations, custom PCB design, dual-core firmware logic, cloud microservices, and a dedicated modern engineering tools evaluation.

Chapter 4 presents and discusses all experimental test results, including regulated power measurements, individual sensor verification, five-state fusion behavior, cloud resource telemetry, LoRa failover proof, latency benchmarks, and hardware troubleshooting.

Chapter 5 addresses occupational health and safety, social and cultural considerations, a structured patent search, open-source copyright and legal compliance, and environmental sustainability standards.

Chapter 6 covers project management, team structure with role justification, planned versus actual Gantt scheduling, itemized Bill of Materials, budget variance monitoring, and operating cost analysis.

Finally, Chapter 7 summarizes the project achievements, reviews objective attainment, notes prototype limitations, and recommends future improvements aligned with emerging engineering trends.

---

# CHAPTER 2: LITERATURE REVIEW

## 2.1 Fundamentals of Laboratory Hazards and Monitoring Principles

Effective safety monitoring begins with understanding the physical and chemical behaviors of laboratory hazards and how electronic sensors detect them. Indoor laboratories typically present four interconnected risk dimensions: thermal rise, airborne volatile gases, open flames, and human occupancy during an emergency.

### 2.1.1 Temperature, Humidity, and Pressure Sensing

Ambient temperature and relative humidity directly influence both chemical volatility and sensitive laboratory instruments. Elevated temperatures accelerate solvent evaporation, increasing airborne vapor concentrations and fire risk. Digital micro-electromechanical system (MEMS) sensors such as the Bosch BME280 measure temperature, relative humidity, and barometric pressure over a digital I2C interface with factory calibration [16]. Compared with older analog thermistors or slower single-wire DHT sensors, digital I2C modules resist electrical noise better and provide rapid, repeatable readings suitable for real-time trend tracking.

### 2.1.2 Metal-Oxide (MOX) Air Quality Sensing and Humidity Compensation

Volatile organic compounds (VOCs) such as ethanol, acetone, and isopropanol evaporate readily during chemical handling and soldering work. Metal-oxide semiconductor (MOX) gas sensors detect these vapors through resistance changes on a heated sensing film when reducing gases react with adsorbed oxygen ions. Unlike basic analog MQ-series sensors that suffer from high power draw, wide unit-to-unit variation, and manual analog calibration, the Sensirion SGP30 integrates multiple sensing elements and on-chip signal processing to output calibrated TVOC (in parts per billion, ppb) and eCO2 (in parts per million, ppm) over I2C [17].

A well-documented engineering property of MOX gas sensors is cross-sensitivity to moisture in the air. Water vapor alters surface conductivity on the metal-oxide layer and shifts raw TVOC readings if uncompensated. To improve accuracy, the SGP30 accepts live absolute humidity values calculated from external temperature and relative humidity sensors using the Magnus approximation formula, enabling dynamic on-chip humidity compensation [17].

### 2.1.3 Non-Imaging Millimeter-Wave (mmWave) Radar vs. PIR Occupancy Sensing

Knowing whether a person is inside a laboratory during a chemical leak or fire is critical for rescue prioritization. Traditional Passive Infrared (PIR) motion sensors only detect large changes in thermal radiation caused by active walking. If a laboratory occupant sits motionless at a microscope, works quietly at a computer, or faints due to toxic fumes, a standard PIR sensor resets to unoccupied after a few seconds.

Conversely, 24 GHz Frequency-Modulated Continuous-Wave (FMCW) millimeter-wave radar modules such as the HLK-LD2410C transmit low-power radio waves and measure micro-Doppler reflections caused by both walking movement and tiny chest movements during human breathing [18]. This allows reliable classification of empty, moving, and stationary human targets along with target distance, while preserving complete visual privacy compared with optical cameras [2], [10].

### 2.1.4 Optical Infrared Flame Detection and False-Alarm Risks

Combustion flames emit strong electromagnetic radiation in the near-infrared spectrum between approximately 760 nm and 1100 nm. Low-cost photodiode IR flame detectors respond within milliseconds when exposed to radiation in this band. However, standalone IR flame sensors are vulnerable to false triggers from direct sunlight, incandescent lamps, halogen bench lights, or electrical wiring faults. Industrial fire safety literature emphasizes that pairing optical flame detection with secondary physical evidence, such as elevated temperature or rising combustion gas/VOC levels, is essential to eliminate nuisance evacuations [7], [11], [21].

## 2.2 IoT Communication Protocols and Edge-Cloud Architectures

Designing a dependable laboratory safety network requires matching communication protocols to both routine telemetry and worst-case emergency conditions.

### 2.2.1 MQTT Publish/Subscribe Messaging and WebSocket Tunneling

Message Queuing Telemetry Transport (MQTT) is an ISO-standardized, lightweight publish/subscribe protocol built for resource-constrained IoT nodes. Instead of requiring direct point-to-point connections, sensor nodes publish compact JavaScript Object Notation (JSON) messages to structured topics managed by a central broker, while backend services and dashboards subscribe to relevant topics [3], [5]. MQTT also supports a Last Will and Testament (LWT) mechanism, allowing the broker to notify operators automatically if a monitoring board unexpectedly loses power or network connectivity.

In university campuses, institutional firewalls frequently block standard raw MQTT TCP ports (port 1883 or 8883). Wrapping MQTT packets inside Secure WebSockets (WSS) over standard HTTPS port 443 allows encrypted bidirectional telemetry to traverse campus networks cleanly while remaining compatible with zero-trust tunnel proxies [2], [3].

### 2.2.2 LoRa Sub-GHz Radio for Network-Resilient Fallback

Wireless Local Area Networks (Wi-Fi, IEEE 802.11) offer high bandwidth for dashboards and firmware updates, but they depend completely on campus routers, access points, and upstream internet links. During a power trip, router crash, or fire-induced infrastructure failure, Wi-Fi-only monitoring nodes go silent immediately.

Long Range (LoRa) modulation uses Chirp Spread Spectrum (CSS) technology in license-exempt sub-GHz bands (such as 433 MHz) to achieve high receiver sensitivity and strong indoor wall penetration at low transmit power [4], [6], [10]. Although LoRa supports much smaller payloads (typically up to 255 bytes) than Wi-Fi, a compact JSON hazard alert fits easily inside a single radio frame. Pairing primary Wi-Fi with an automatic 433 MHz LoRa fallback link to an independent gateway combines high-bandwidth routine monitoring with resilient emergency alerting [4], [10].

### 2.2.3 Decoupled Cloud Middleware and Time-Series Storage

Modern IoT backends decouple message ingestion, logic processing, database storage, and user presentation into independent microservices [3], [5]. Flow-based middleware such as Node-RED subscribes to MQTT brokers, filters repeated alert messages using Report-by-Exception (RBE) logic, dispatches multi-channel notifications, and exposes REST and WebSocket APIs. Time-series databases such as InfluxDB v2 are engineered specifically for timestamped sensor streams, offering efficient compression and rapid window-averaged queries compared with conventional relational tables [5].

## 2.3 Review of Related Prior Works

Six recent peer-reviewed journal articles published between 2021 and 2026 were reviewed in detail to benchmark hardware architectures, sensing modalities, communication resilience, and response performance.

### 2.3.1 Multi-Sensor Indoor Environment and Safety Framework (Naing et al., 2026)

Naing et al. [2] presented a privacy-conscious, non-imaging IoT framework for indoor environment and safety awareness using ESP32/Arduino sensor nodes communicating via MQTT with a Raspberry Pi edge gateway. Their prototype measured CO2, temperature, humidity, VOC gas-resistance trends, and triaxial vibration activity. Controlled tests showed CO2 rising clearly from 395.47 ppm (open-door baseline) to 1083.16 ppm (closed occupied room), while 1000-message MQTT evaluations verified zero packet loss under QoS Level 1 over local Wi-Fi.

While Naing et al. demonstrated the value of privacy-preserving non-imaging sensing and protocol-level MQTT testing, their system was designed purely for passive awareness. It did not include flame detection, automated emergency actuators (such as exhaust fans or suppression), or any non-Wi-Fi radio fallback if local network connectivity fails.

### 2.3.2 MQTT and Node-RED Hazardous Gas Monitoring Architecture (Medina-Perez et al., 2021)

Medina-Perez et al. [3] designed an end-to-end IoT architecture based on MQTT, Node-RED middleware, a web server database, and a browser map dashboard to monitor indoor radon gas concentrations automatically. Their study validated the simplicity and modularity of using Node-RED to route incoming MQTT sensor telemetry into persistent storage and real-time web visualizations.

However, the architecture in [3] targeted only a single gas hazard (radon), lacked multi-sensor cross-validation to reject sensor faults, provided no automated local ventilation control, and relied entirely on continuous IP network connectivity without radio failover.

### 2.3.3 Fault-Tolerant LoRaWAN Fire Surveillance System (Safi et al., 2022)

Safi et al. [4] developed a fault-tolerant smart building fire detection system using Wi-Fi LoRa 32 boards equipped with smoke, LPG, combustible gas, temperature, and humidity sensors communicating over LoRaWAN. Field experiments evaluated received signal strength (RSSI), network delay, and response time across distances up to 600 m outdoors and across three building floors indoors using 16 to 64 byte payloads.

Their findings confirmed that sub-GHz LoRa communication penetrates multi-floor building structures reliably without depending on local Wi-Fi infrastructure. Nevertheless, their system did not incorporate deterministic local hazard actuation (such as automatic fan shutdown during fire), non-imaging occupant presence detection, or modern web dashboard analytics with role-based administration.

### 2.3.4 Edge Computing Smart Building Fire and Gas Alert System (Maltezos et al., 2022)

Maltezos et al. [7] introduced the SB112 smart building fire and gas leakage alert system integrating temperature, humidity, smoke, flame, carbon monoxide, LPG, and CNG sensors with an EdgeX Foundry distributed edge computing platform. In end-to-end testing, their platform published sensor telemetry and fire alerts to smart-city middleware with an average edge latency of 32 ms and initiated automated Next Generation 112 (NG112) emergency calls to public safety answering points.

Although Maltezos et al. achieved impressive edge processing speed and rich multi-gas sensing, EdgeX Foundry requires heavier edge computing hardware and complex institutional NG112 telecom integration. Such enterprise overhead exceeds the budget, simplicity, and maintenance constraints of typical university teaching laboratories.

### 2.3.5 LoRa-Based Multi-Node Laboratory Safety System (Qin et al., 2025)

Qin et al. [10] specifically targeted research laboratories using a multi-node cloud-edge-app safety monitoring system built over a LoRa star topology with heterogeneous NB-IoT and Wi-Fi links. Their system combined temperature, humidity, flame, alcohol, and CO sensors with a Raspberry Pi facial recognition module (95.2% accuracy) and an OpenMV camera running color-space blob analysis for dual-channel fire detection. Field testing achieved stable LoRa links up to 0.8 km indoors and emergency actuation latencies ranging from 0.3 s to 5.5 s.

This study represents the closest academic benchmark to a smart laboratory safety platform. However, relying on cameras (Raspberry Pi facial recognition and OpenMV vision) raises student and staff privacy concerns, increases hardware cost and power draw, and degrades under poor lighting or visual occlusion. It also depends on proprietary commercial cloud ecosystems (Alibaba Cloud and Gizwits) rather than self-hosted open-source infrastructure.

### 2.3.6 Low-Latency LoRaWAN Monitoring for High-Risk Industrial Sites (Tamang et al., 2022)

Tamang et al. [6] investigated reliable, low-latency LoRaWAN communication for wearable toxic and flammable gas detectors in Factories at Major Accident Risk (FMAR). Their work highlighted a critical engineering trade-off in LoRa networks: routine periodic data packets can tolerate longer intervals, whereas urgent threshold-breaching hazard packets require immediate prioritized transmission without colliding with regular traffic or exhausting duty cycles.

This principle directly informs the dynamic dual-mode publishing architecture adopted in the present project, which separates low-frequency periodic logging (every 3 minutes during normal operation) from immediate edge-triggered 1 Hz burst publishing during emergencies.

## 2.4 Comparative Analysis and Research Gap

Synthesizing the six benchmark studies reveals a clear engineering gap for university laboratory environments. Existing solutions tend to optimize one aspect in isolation while leaving critical vulnerabilities elsewhere: Wi-Fi and Node-RED frameworks lack offline failover and local fail-safe actuation [2], [3]; LoRa-only networks lack rich real-time cloud analytics and local fire-versus-gas actuator discrimination [4], [6]; and camera-assisted or EdgeX-based laboratory systems introduce high cost, privacy concerns, or deployment complexity [7], [10].

Table 2.1 compares the six reviewed works directly against the proposed Smart Laboratory Safety Monitoring System across sensing, actuation, communication resilience, cloud design, and privacy.

| Study (Year) | Controller & Comms | Sensors Used | Local Auto-Actuation | Offline Fallback | Cloud / User Interface | Key Limitation / Gap Addressed |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Naing et al. (2026) [2] | ESP32/Arduino + Raspberry Pi; Wi-Fi MQTT | CO2, Temp, Humidity, VOC trend, Vibration | No (monitoring only) | No (Wi-Fi dependent) | Local dashboard & CSV logs | No flame detection, no local hazard mitigation, no radio fallback |
| Medina-Perez et al. (2021) [3] | IoT node; Wi-Fi MQTT | Radon gas only | No | No (IP network only) | Node-RED, DB & web map | Single-gas focus, no sensor fusion or fault rejection, no actuation |
| Safi et al. (2022) [4] | Wi-Fi LoRa 32; LoRaWAN (up to 600 m) | Smoke, LPG, Combustible gas, Temp, Humidity | No local actuator logic | Yes (LoRaWAN primary) | Central LoRaWAN server | No fire vs. gas actuator interlock, no occupancy radar, basic UI |
| Maltezos et al. (2022) [7] | Multisensor + EdgeX Foundry; IP / NG112 | Temp, Humidity, Smoke, Flame, CO, LPG, CNG | No physical mitigation | No LoRa fallback | Smart-city middleware & NG112 call | High hardware/telecom complexity unsuitable for low-cost campus labs |
| Qin et al. (2025) [10] | Multi-node + Raspberry Pi + OpenMV; LoRa/Wi-Fi/NB-IoT | Temp, Humidity, Flame, Alcohol, CO, Cameras | Yes (0.3 to 5.5 s latency) | Yes (LoRa star network) | Alibaba Cloud Web & Gizwits App | Camera privacy concerns, higher BOM cost, vendor cloud lock-in |
| Tamang et al. (2022) [6] | Wearable node; LoRaWAN (Scheduled DCP) | Electrochemical & catalytic gas | No (wearable alert) | Yes (LoRaWAN) | Central industrial controller | Focused on wearable gas links, no stationary room mitigation or dashboard |
| **Proposed System (This Project)** | **ESP32-S3 + XIAO ESP32C3; Wi-Fi WSS MQTT + 433 MHz LoRa** | **BME280, SGP30, HLK-LD2410C Radar, IR Flame** | **Yes (0 s edge C++ fail-safe; 5 states)** | **Yes (Auto 433 MHz LoRa Gateway, 1.0 s)** | **Azure Docker, Node-RED, InfluxDB, Netlify, Telegram, FCM** | **Unifies low cost (RM 301.66), privacy-safe radar, glitch rejection & custom PCBs** |

Table 2.1: Comparative Analysis of Reviewed Literature and the Proposed System

As shown in Table 2.1, the proposed system closes four major gaps simultaneously. First, it enforces deterministic, zero-latency local mitigation on a dedicated CPU core so safety responses continue even if both Wi-Fi and cloud servers fail. Second, it introduces explicit five-state sensor fusion that separates gas leaks (exhaust fan ON), confirmed fire (exhaust fan OFF, mist atomizer ON), and isolated IR flame glitches (all actuators locked OFF). Third, it uses non-imaging 24 GHz mmWave radar to detect stationary or fainted occupants without violating laboratory privacy. Fourth, it integrates open-source Docker microservices, zero-trust tunneling, centralized fleet alerting, and custom PCBs within a low student-accessible budget.

## 2.5 Chapter Summary

This chapter reviewed the physical principles behind digital climate sensing, humidity-compensated MOX gas detection, non-imaging mmWave radar occupancy tracking, and optical flame discrimination. It also examined MQTT over WebSockets, sub-GHz LoRa fallback links, and decoupled cloud architectures. A critical synthesis of six recent peer-reviewed studies established a clear research gap, providing the technical foundation for the engineering methodology presented in Chapter 3.

---

# CHAPTER 3: PROJECT METHODOLOGY AND TECHNICAL IMPLEMENTATION

## 3.1 Overall Development Methodology

To keep hardware design, firmware programming, cloud deployment, and testing tightly synchronized, this project followed a structured seven-phase engineering lifecycle. Rather than treating hardware and software as isolated silos, overlapping phases allowed continuous verification of power stability, sensor accuracy, and communication reliability throughout the 15-week semester.

Figure 3.1 illustrates the complete seven-phase development procedure, showing the progression from stakeholder requirement gathering through dual custom PCB fabrication, dual-core firmware development, cloud deployment, and final validation.

![Figure 3.1: Seven-phase project development methodology.](figures/generated/diag_project_procedure.png)

In Phase 1, the team conducted literature benchmarking and a university-wide laboratory safety survey to ground every technical requirement in real user needs. Phases 2 and 3 focused on circuit calculations, EasyEDA schematic capture, custom PCB fabrication, soldering, and benchtop verification of every voltage rail and sensor bus.

Phases 4, 5, and 6 developed the dual-core FreeRTOS firmware, the Azure Docker cloud backend, and the Netlify web dashboard in parallel using shared MQTT JSON contracts. Finally, Phase 7 executed end-to-end hazard state testing, Wi-Fi-disabled LoRa fallback trials, and full technical documentation.

## 3.2 Stakeholder Needs Assessment and Market Survey

Before finalizing hardware components and software features, a structured stakeholder survey was conducted across university laboratory users to validate the problem statement and establish clear design priorities. A total of 113 respondents participated in the survey, consisting of 67 students (59.3%) and 46 academic and technical staff (40.7%, including lecturers, laboratory assistants, and safety officers).

In addition, a bilingual laboratory assistant interview questionnaire was prepared (summarized in Appendix C) to examine daily inspection routines, after-hours incident response delays, and ventilation control practices. Figure 3.2 summarizes six key quantitative findings from the survey responses.

![Figure 3.2: Key quantitative findings from the university laboratory safety survey (n = 113).](figures/generated/grid_survey_findings.png)

The survey findings exposed critical operational weaknesses in existing laboratory routines. Among the 46 staff respondents, 32.6% rely purely on manual physical inspections and 6.5% have no regular monitoring system. Consequently, 84.8% of staff reported major or moderate difficulties detecting unsafe conditions when laboratories are unattended.

When asked about wireless IoT adoption risks, 84.8% of staff identified campus Wi-Fi outages as their top concern, followed by sensor accuracy and reliability (60.9%) and installation or maintenance cost (82.6% moderate to major concern). Meanwhile, 89.6% of surveyed students stated they would feel safer with automated gas and fire detection, and 88.1% actively supported deploying an IoT safety system (with zero opposition). Table 3.1 maps each key survey result directly to a concrete engineering decision implemented in this prototype.

Table 3.1: Translation of Stakeholder Survey Findings into Engineering Design Requirements

| Survey Metric (Respondent Group) | Measured Result | Direct Engineering Design Decision |
| :--- | :--- | :--- |
| Unattended hazard detection issues (Staff, n = 46) | 84.8% (39 of 46) | Continuous 24/7 digital monitoring with remote Telegram and FCM push alerts |
| Top desired safety features (Staff, n = 46) | 82.6% mobile alerts; 73.9% dashboard; 71.7% auto-mitigation | Centralized Fleet Telegram Hub, live Netlify dashboard, and automated local actuators |
| Concern over Wi-Fi outage disabling alerts (Staff, n = 46) | 84.8% (39 of 46) | Dedicated 433 MHz LoRa SX1278 failover + XIAO ESP32C3 Gateway + offline edge rules |
| Concern over sensor accuracy and false alarms (Staff, n = 46) | 60.9% (28 of 46) | Factory-calibrated I2C sensors (BME280, SGP30), 5-state fusion, and State 4 glitch lock |
| Acceptable single-lab setup price (Staff, n = 46) | 37.0% under RM 500; 47.8% RM 500 to RM 1,000 | Low-cost dual-PCB build totaling RM 301.66 with RM 0/month cloud hosting |
| Support for smart safety monitoring (Students, n = 67) | 88.1% support; 89.6% feel safer | Privacy-preserving non-imaging mmWave radar (zero cameras) and clear local visual cues |

## 3.3 System Architecture Overview

The completed Smart Laboratory Safety Monitoring System uses a four-layer decoupled architecture spanning edge perception, redundant wireless transport, containerized cloud middleware, and web/mobile presentation. Figure 3.3 presents the complete end-to-end architecture deployed for this project.

![Figure 3.3: Overall end-to-end architecture of the Smart Laboratory Safety Monitoring System.](../Poster/assets/product_architecture.png)

At the Edge Perception Layer, the Main Node (ESP32-S3-N16R8) continuously reads four sensor subsystems and executes local actuator control directly on Core 1. This guarantees that local alarms, ventilation fans, and fire mist suppression operate instantaneously even if both campus Wi-Fi and cloud servers fail.

At the Redundant Communication Layer, the Main Node normally publishes JSON telemetry over encrypted Secure WebSockets (`wss://lab-mqtt.ikmaliman.my/mqtt`) via Wi-Fi. If Wi-Fi drops, Core 0 automatically transmits compact emergency payloads over 433 MHz LoRa radio to the independent Gateway Node (Seeed Studio XIAO ESP32C3) placed on a separate power source and backup network, which immediately forwards the packet to the cloud broker.

At the Cloud Backend Layer, a Microsoft Azure virtual machine runs four isolated Docker containers: Eclipse Mosquitto 2.0, Node-RED 4.0, InfluxDB v2.7, and Cloudflare Zero Trust Tunnel (`cloudflared`). Finally, at the Presentation and Alert Layer, users monitor real-time and historical data via the Netlify web dashboard (`iotdashboard.ikmaliman.my`) and receive instant notifications through the centralized Telegram Fleet Bot and browser FCM Web Push.

## 3.4 Hardware Selection and Engineering Specifications

Every electronic component was selected based on signal accuracy, electrical stability, ease of replacement, and compliance with the RM 350.00 project budget. Rather than presenting standalone stock images across separate pages, the physical components are organized cleanly into three functional hardware groups.

### 3.4.1 Controllers, Wireless Transceivers, and Power Regulation

Figure 3.4 displays the six core processing, radio communication, and power regulation modules used across the Main Node and Gateway Node.

![Figure 3.4: Controllers, RF transceiver, and power regulation components used in both nodes.](figures/generated/grid_A_controllers_power.png)

The ESP32-S3-N16R8 was chosen for the Main Node because its dual-core Xtensa LX7 processor (240 MHz), 16 MB Flash, and 8 MB Octal PSRAM allow strict hardware-versus-network core isolation alongside a 2 MB LittleFS web portal and dual 4 MB OTA slots [19]. For the Gateway Node, the Seeed Studio XIAO ESP32C3 was chosen over generic bare clone boards because it includes a metal RF shield, genuine USB-C termination resistors, and an external U.FL 2.4 GHz antenna connector for stable 24/7 Wi-Fi reception [20]. Table 3.2 summarizes their technical specifications and engineering roles.

Table 3.2: Specifications of Controllers, Radio Transceivers, and Power Modules

| Component | Key Electrical / Technical Specification | Role in System |
| :--- | :--- | :--- |
| ESP32-S3-N16R8 | Dual-core 240 MHz, 16 MB Flash, 8 MB PSRAM, Wi-Fi, 3.3 V logic | Main Node sensor polling, fusion state machine, portal, MQTT/LoRa |
| Seeed Studio XIAO ESP32C3 | 32-bit RISC-V 160 MHz, 4 MB Flash, metal RF shield, external U.FL Wi-Fi | 24/7 independent LoRa-to-Cloud fallback Gateway Node |
| LoRa SX1278 (Ra-02) | 433 MHz ISM band, SPI interface, 3.3 V supply, up to 120 mA TX burst | Peer-to-peer emergency radio link when lab Wi-Fi drops (2 units) |
| LM2596S Buck Converter | 4.5 to 40 V input, adjustable 5.12 V output, up to 3 A rating | Steps 12 V adapter input down to main 5 V power rail |
| AMS1117-3.3V Regulator | 5 V input, 3.30 V fixed linear output, 800 mA max (2 units) | Dedicated isolated 3.3 V RF rails for LoRa modules on both nodes |
| 12 V DC Power Adapter | 12 V 3 A regulated wall adapter (12.74 V measured) | Primary DC power source feeding the Main Node toggle switch |

### 3.4.2 Environmental, Gas, Radar, and Optical Sensors

Figure 3.5 shows the four sensing modules integrated onto the Main Node to capture thermal, chemical, occupancy, and optical combustion indicators simultaneously.

![Figure 3.5: Environmental, gas, mmWave radar, and optical flame sensors integrated on the Main Node.](figures/generated/grid_B_sensors.png)

Using digital I2C interfaces for both the BME280 and SGP30 removes analog ADC noise and simplifies PCB routing across two shared GPIO pins. The HLK-LD2410C 24 GHz radar communicates over dedicated hardware UART at 256,000 baud to provide micro-motion breathing detection without using cameras, while the IR flame sensor connects directly to a hardware interrupt pin for instant optical fire detection. Table 3.3 summarizes the sensor specifications.

Table 3.3: Specifications of Main Node Input Sensors

| Sensor Module | Measured Parameters & Range | Interface & Supply | Selection Justification |
| :--- | :--- | :--- | :--- |
| Bosch BME280 [16] | Temp (-40 to 85 C, +/-1 C), Humidity (0 to 100% RH), Pressure (300 to 1100 hPa) | I2C (`0x76`), 3.3 V | Fast, factory-calibrated digital climate readings plus humidity input for SGP30 |
| Sensirion SGP30 [17] | TVOC (0 to 60,000 ppb), eCO2 (400 to 60,000 ppm) | I2C (`0x58`), 3.3 V | Multi-pixel digital MOX sensor with on-chip humidity compensation and low power |
| HLK-LD2410C [18] | Human presence (`none`, `moving`, `stationary`), distance up to 600 cm | UART (256,000 baud), 5 V | Detects still/fainted occupants via breathing motion while preserving full privacy |
| IR Flame Sensor | Near-infrared flame spectrum (760 to 1100 nm), digital comparator output | Digital GPIO (ISR), 3.3 V | Sub-millisecond optical fire trigger cross-checked by sensor fusion against heat/VOC |

### 3.4.3 Actuators and Local User Interface Modules

Figure 3.6 presents the five local output and mitigation components mounted on the Main Node enclosure and laboratory diorama.

![Figure 3.6: Local display, visual status indicator, relay, ventilation, atomizer, and audible buzzer components.](figures/generated/grid_C_actuators_ui.png)

Each actuator serves a distinct safety role determined by the active hazard state. Table 3.4 lists their specifications and assigned safety functions.

Table 3.4: Specifications of Local Display, Indicators, and Safety Actuators

| Component | Operating Specification | Interface & Supply | Functional Safety Role |
| :--- | :--- | :--- | :--- |
| 1.3-inch SH1106 OLED | 128 x 64 monochrome display, I2C 100 kHz | I2C (`0x3C`), 3.3 V | Shows live Temp, Humidity, TVOC, eCO2, State, Radar type/distance, and LAN IP |
| WS2812B ARGB LED | Single-wire addressable RGB strip, 5 V PWM | GPIO 21 (330 Ohm), 5 V | Instant room-wide visual state cue (Green, Yellow, Flash Yellow, Red, Blue) |
| 2-Channel 5 V Relay | Opto-isolated dual SPDT relays (IN1, IN2) | GPIO 5 & 6, 5 V rail | Switches high-current exhaust fans (CH1) and fire mist atomizer (CH2) cleanly |
| 2x 5 V DC Exhaust Fans | Dual 5 V axial fans driven via Relay CH1 | Switched 5 V rail | Clears toxic vapors in States 1 and 2; forced OFF in State 3 fire |
| Ultrasonic Atomizer | 5 V piezo mist module driven via Relay CH2 | Switched 5 V rail | Safely simulates emergency fire mist suppression in State 3 without water damage |
| Active Buzzer Module | Low-level trigger PNP audible piezo buzzer | GPIO 7, 3.3 V rail | Emits intermittent beeps in States 1 and 2 and continuous alarm in State 3 |

## 3.5 Power Distribution, Engineering Calculations, and Custom PCB Design

A common failure point in multi-sensor IoT prototypes is microcontroller brownout when high-current actuators (fans, relays, PWM LED strips) or 120 mA LoRa radio bursts pull down the shared voltage supply. To prevent resets during an emergency, the hardware uses a strict multi-rail star-ground topology.

### 3.5.1 Multi-Rail Star-Ground Power Architecture

Figure 3.7 diagrams the complete power distribution tree for both the Main Node and the independent Gateway Node.

![Figure 3.7: Multi-rail power distribution architecture with star-ground topology for both nodes.](figures/generated/diag_power_distribution.png)

On the Main Node, a 12 V 3 A wall adapter passes through a 15 A latching SPST master toggle switch into an LM2596S buck converter manually tuned to 5.12 V (measured unloaded) to offset cable and trace voltage drop under full load. Heavy loads (exhaust fans, ultrasonic atomizer, relay coils, WS2812B LED strip, and HLK-LD2410C radar) draw directly from this external 5.12 V rail, completely bypassing the ESP32-S3 onboard regulator.

Meanwhile, the LoRa SX1278 transceiver and IR flame sensor receive power from a dedicated external AMS1117-3.3V regulator decoupled with 10 uF and 0.1 uF input capacitors and 22 uF tantalum plus 0.1 uF ceramic output capacitors placed right beside the radio VCC pin. All component grounds return directly to the LM2596S `OUT-` star-ground reference to prevent ground loops and I2C bus lockups. Similarly, the Gateway Node feeds its LoRa SX1278 from a second isolated AMS1117-3.3V regulator powered by the XIAO USB-C 5 V rail, keeping the XIAO internal 3.3 V regulator unloaded and cool during continuous 24/7 operation.

### 3.5.2 Quantitative Circuit and Signal Engineering Calculations

To ensure reliable operation across worst-case emergency loads, five fundamental engineering calculations were performed prior to PCB layout:

1. **System Current and Power Budget:** Summing active operating currents across the ESP32-S3 (~200 mA Wi-Fi active), HLK-LD2410C (~80 mA), BME280/SGP30/OLED/Flame/Buzzer (~95 mA), WS2812B (~180 mA at medium brightness), Relay coils (~140 mA), dual 5 V fans or atomizer (~350 mA peak active), and LoRa TX burst (~120 mA) produces a worst-case 5 V rail peak load of approximately 1.16 A (~5.9 W). The LM2596S (3 A rated) operates at under 39% of its maximum current capacity, leaving a generous 61% safety margin. Normal continuous idle draw averages approximately 0.70 A to 0.95 A (3.5 W to 4.9 W).
2. **AMS1117-3.3V Linear Regulator Thermal Dissipation:** During a peak 120 mA LoRa transmit burst from the 5.12 V rail to 3.30 V, the power dissipated as heat across the AMS1117 package is:

$$P_{diss} = (V_{in} - V_{out}) \times I_{peak} = (5.12\text{ V} - 3.30\text{ V}) \times 0.120\text{ A} = 0.218\text{ W}$$

Because a standard SOT-223 AMS1117 safely dissipates over 0.8 W without an external heatsink, a transient 0.218 W load keeps the regulator well below thermal shutdown limits.
3. **Effective Shared I2C Bus Pull-Up Resistance:** Both the BME280 and SGP30 breakout modules include onboard 10 kOhm pull-up resistors on SDA and SCL. Connected in parallel on GPIO 8 and GPIO 9, their combined equivalent resistance is:

$$R_{eq} = \frac{10\text{ k}\Omega \times 10\text{ k}\Omega}{10\text{ k}\Omega + 10\text{ k}\Omega} = 5.0\text{ k}\Omega$$

This 5.0 kOhm value falls right inside the optimal 2.2 kOhm to 10 kOhm window for clean 100 kHz I2C rise times without requiring extra external pull-up resistors.
4. **SGP30 Absolute Humidity Compensation Formula:** To prevent indoor moisture swings from distorting TVOC readings, the firmware computes live absolute humidity ($AH$, in $\text{mg/m}^3$) from BME280 temperature ($T$, in $^{\circ}\text{C}$) and relative humidity ($RH$, in %) using the Sensirion Magnus approximation [17]:

$$AH = 216.7 \times \frac{\frac{RH}{100} \times 6.112 \times \exp\left(\frac{17.62 \times T}{243.12 + T}\right)}{273.15 + T} \times 1000$$

5. **LoRa Payload Size vs. Maximum Packet Limit:** The full Main Node telemetry JSON payload averages 187 bytes, fitting cleanly within the 255-byte hardware FIFO limit of the SX1278 LoRa transceiver with a 68-byte headroom margin for future fields.

Table 3.5 summarizes these verified design margins.

Table 3.5: Summary of Key Electrical, Thermal, and Signal Design Calculations

| Design Parameter | Calculated Value | Component / Standard Limit | Engineering Margin / Status |
| :--- | :--- | :--- | :--- |
| Peak 5 V Rail Current (Worst Case) | ~1.16 A (~5.9 W) | LM2596S max 3.0 A | > 60% current headroom (Safe) |
| AMS1117 Peak Thermal Dissipation | 0.218 W (at 120 mA TX) | SOT-223 ~0.8 to 1.0 W | No heatsink needed (Safe) |
| Combined I2C Pull-Up Resistance | 5.0 kOhm (`10k // 10k`) | 2.2 kOhm to 10 kOhm (100 kHz) | Clean signal edges (Optimal) |
| WS2812B Bulk Reservoir & Series R | 1000 uF + 330 Ohm | Prevents PWM voltage dip & ringing | Hardware protected (Verified) |
| LoRa JSON Emergency Payload | ~187 bytes | SX1278 255-byte packet FIFO | 68 bytes spare headroom (Safe) |

### 3.5.3 GPIO Pinout Allocation (Strapping-Safe Design)

Both microcontrollers were mapped carefully to avoid boot strapping pins (GPIO 0, 3, 45, and 46 on ESP32-S3; GPIO 2, 8, and 9 on ESP32-C3) so external sensors or SPI lines can never force accidental bootloader mode after power cuts. Tables 3.6 and 3.7 document the exact finalized pin assignments for both custom PCBs.

Table 3.6: Main Node (ESP32-S3-N16R8) Finalized GPIO Pinout Configuration

| Subsystem / Bus | Component Pin | ESP32-S3 GPIO | Engineering Notes |
| :--- | :--- | :--- | :--- |
| Shared I2C Bus (100 kHz) | SDA / SCL | GPIO 8 / GPIO 9 | Shared by BME280 (`0x76`), SGP30 (`0x58`), SH1106 OLED (`0x3C`) |
| HLK-LD2410C Radar (UART1) | Radar TX / RX | GPIO 18 (RX) / GPIO 17 (TX) | Pre-crossed on PCB header; 256,000 baud HardwareSerial(1) |
| LoRa SX1278 (SPI Bus) | SCK / MISO / MOSI | GPIO 12 / GPIO 13 / GPIO 11 | High-speed SPI bus; isolated AMS1117 3.3 V supply |
| LoRa SX1278 Control | CS (NSS) / RST / DIO0 | GPIO 10 / GPIO 14 / GPIO 15 | Hardware interrupt DIO0 + controlled boot reset |
| IR Flame Sensor | Digital Out (DO) | GPIO 4 | Hardware ISR (`CHANGE`); 3.3 V powered for safe logic level |
| 2-Channel Relay Module | IN1 (Fan) / IN2 (Atomizer) | GPIO 5 / GPIO 6 | Switches 5 V exhaust fans (CH1) and mist atomizer (CH2) |
| Active Buzzer Module | Signal (I/O) | GPIO 7 | Powered from 3.3 V rail so 3.3 V GPIO HIGH turns PNP OFF |
| WS2812B ARGB LED | Data In (DIN) | GPIO 21 | Protected by 330 Ohm series resistor and 1000 uF bulk cap |

Table 3.7: Gateway Node (Seeed Studio XIAO ESP32C3) Strapping-Safe SPI Pinout

| Subsystem / Bus | Component Pin | XIAO Pin (GPIO) | Engineering Notes |
| :--- | :--- | :--- | :--- |
| LoRa SX1278 SPI Clock | SCK | D2 (GPIO 4) | Custom SPI avoids strapping pins D0, D8, D9 |
| LoRa SX1278 SPI Data | MISO / MOSI | D3 (GPIO 5) / D4 (GPIO 6) | `SPI.begin(4, 5, 6, 7)` initialized in firmware |
| LoRa SX1278 Control | CS / RST / DIO0 | D5 (GPIO 7) / D1 (GPIO 3) / D10 (GPIO 10) | Clean packet receive interrupt without boot conflicts |
| Isolated RF Power | AMS1117 VIN / VOUT | 5V Pin -> 3.30 V VOUT | XIAO onboard 3V3 pin left unloaded for 24/7 thermal safety |

### 3.5.4 Custom PCB Fabrication and Physical Prototype Assembly

Rather than relying on fragile jumper wires and breadboards, both nodes were designed as custom two-layer PCBs in EasyEDA Pro and fabricated professionally. Every sensor and controller uses 2.54 mm female pin headers so any faulty module can be replaced in seconds without desoldering, while critical capacitors and resistors are direct-soldered through-hole components for vibration resistance.

Figures 3.8 and 3.9 display the fabricated and hand-soldered custom PCBs for the Main Node (82 mm by 142 mm) and Gateway Node (40 mm by 68 mm), showing both top component silkscreen and clean bottom solder joints.

![Figure 3.8: Fabricated and populated Main Node custom PCB (82 mm x 142 mm), top and bottom views.](figures/pcb_main_bare_top_bottom.png)

![Figure 3.9: Fabricated and populated Gateway Node custom PCB (40 mm x 68 mm), top and bottom views.](figures/pcb_gateway_top_bottom.png)

After board-level soldering and continuity testing, the Main Node PCB was mounted inside a compact black protective enclosure with carefully planned physical sensor placement. The BME280, SGP30, HLK-LD2410C radar, OLED display, and WS2812B LED strip face outward through cleanly cut front-panel openings for unobstructed airflow and clear visibility. The IR flame sensor, master toggle switch, and 433 MHz LoRa antenna mount along the top and side surfaces for wide optical line-of-sight and minimal metal signal blocking, while the dual 5 V exhaust fans and ultrasonic atomizer sit externally beside the enclosure to keep moisture completely separated from electronics.

Figures 3.10, 3.11, 3.12, and 3.13 show the annotated Main Node exterior, internal enclosure wiring, assembled Gateway Node, and full laboratory demonstration setup.

![Figure 3.10: Annotated exterior layout of the assembled Main Node enclosure and external actuators.](figures/assembly_main_outside_overview.png)

![Figure 3.11: Annotated internal assembly of the Main Node showing custom PCB, buck converter, and relays.](figures/assembly_main_inside_overview.png)

![Figure 3.12: Assembled Gateway Node showing XIAO ESP32C3, LoRa SX1278, AMS1117, and decoupling capacitors.](figures/assembly_gateway_overview.png)

![Figure 3.13: Complete laboratory demonstration diorama showing enclosure, fans, misting unit, and Gateway Node.](figures/assembly_diorama_final.jpeg)

## 3.6 Dual-Core Firmware Architecture and Sensor Fusion Logic

To guarantee that network retries, TLS handshakes, or web dashboard requests can never slow down emergency hazard detection, the Main Node firmware (`v2.0`, Arduino IDE 2.3.11, Espressif Core 3.x) divides responsibilities strictly across the two physical CPU cores of the ESP32-S3 using FreeRTOS.

### 3.6.1 Dual-Core FreeRTOS Allocation and Inter-Task Communication

Figure 3.14 illustrates the complete dual-core software architecture and synchronization primitives implemented in the firmware.

![Figure 3.14: Dual-core FreeRTOS task separation and inter-task communication on ESP32-S3.](figures/generated/diag_freertos_architecture.png)

Core 1 is reserved exclusively for high-priority hardware tasks. An interrupt service routine (`onFlameISR` on GPIO 4) captures optical flame transitions immediately. A deterministic 1 Hz loop polls the BME280 and SGP30 over 100 kHz I2C, feeds live Magnus absolute humidity compensation to the SGP30, parses continuous 256,000-baud frames from the HLK-LD2410C radar (`none`, `moving`, or `stationary` plus distance in cm), updates the SH1106 OLED screen, and runs the five-state sensor fusion engine to switch GPIO actuators directly.

Core 1 communicates safely with Core 0 using a FreeRTOS Mutex (`sensorMutex`) protecting the shared `SensorSnapshot` structure and a non-blocking `telemetryQueue`. Core 0 handles all asynchronous network work: the three-tab LittleFS admin portal (`WebServer` port 80), dynamic MQTT publishing via a custom `WsClientBridge` TLS WebSocket adapter, automatic 433 MHz LoRa fallback whenever Wi-Fi/MQTT is unreachable, and remote GitHub OTA updates.

### 3.6.2 Five-State Sensor Fusion Matrix and Dynamic Publishing

The core safety intelligence resides in the five-state sensor fusion matrix running on Core 1. Cross-referencing optical flame, ambient temperature, rapid thermal rise, and airborne TVOC concentrations enables the controller to distinguish real fires from chemical leaks and false optical triggers. Figure 3.15 shows the state transition architecture, and Table 3.8 defines the exact implemented firmware logic from `main_node.ino`.

![Figure 3.15: Five-state sensor fusion logic and safety interlock state machine.](figures/generated/diag_state_machine.png)

Table 3.8: Finalized Five-State Sensor Fusion Logic Matrix and Actuator Outputs

| Safety State | Exact Firmware Trigger Condition | LED Indicator | Exhaust Fan | Atomizer (Sprinkler) | Buzzer Pattern | Telemetry Rate |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **State 0: Normal** | `TVOC <= 500 ppb` AND `Flame == 0` | Solid Green | OFF | OFF | OFF | 3 min avg + instant radar |
| **State 1: Warning (Minor Leak)** | `500 < TVOC <= 1500 ppb` AND `Flame == 0` | Solid Yellow | **ON** | OFF | Beep 2x / 2 s | 1 Hz burst + edge alert |
| **State 2: Critical (Severe Leak)** | `TVOC > 1500 ppb` AND `Flame == 0` | Flashing Yellow | **ON (Full)** | OFF | Beep 2x / 1 s | 1 Hz burst + edge alert |
| **State 3: Emergency (Fire)** | `Flame == 1` AND (`Temp >= 45 C` OR `TVOC >= 500 ppb` OR rapid rise) | Flashing Red | **FORCED OFF** | **ON (Mist)** | Continuous ON | 1 Hz burst + edge alert |
| **State 4: Sensor Glitch** | `Flame == 1` AND `Temp < 45 C` AND `TVOC < 500 ppb` | Solid Blue | OFF (Locked) | OFF (Locked) | OFF (Muted) | 3 min + maintenance alert |

Two physical safety interlocks are enforced directly in firmware. First, whenever State 3 (Confirmed Fire) activates, the exhaust fan is immediately forced OFF to avoid pulling fresh oxygen into active flames, while the ultrasonic atomizer activates mist suppression. Second, whenever the flame sensor triggers alone without confirming heat or VOC smoke (State 4), all evacuation actuators remain locked OFF and a maintenance alert is transmitted instead of triggering a panic evacuation.

To balance database efficiency with rapid emergency visibility, the firmware runs dual publishing modes. In safe states (States 0 and 4), environmental readings are averaged over 3 minutes using lightweight running sum and count variables, while human radar state transitions (`none`, `moving`, `stationary`) publish immediately without triggering unnecessary LoRa traffic. The exact millisecond any safety state changes, an edge-trigger override fires immediately and switches telemetry into 1 Hz real-time burst mode throughout States 1, 2, and 3.

### 3.6.3 Embedded Three-Tab Admin Portal and Safe Remote OTA

To avoid hardcoding Wi-Fi passwords inside source code, both the Main Node and Gateway Node serve a cookie-authenticated three-tab administration web portal stored in LittleFS (`v1.6` on Main Node, `v1.1` on Gateway), with automatic Wi-Fi Access Point fallback (`192.168.4.1`) if campus Wi-Fi is unconfigured. Figure 3.16 displays all three embedded tabs running live on the Main Node.

![Figure 3.16: Live three-tab embedded LittleFS administration portal on the Main Node.](figures/ESP32%20GUI.png)

The **Dashboard** tab manages Wi-Fi scanning, portal authentication, ESP32 system health (chip temperature, free heap, Wi-Fi RSSI, CPU clock, uptime), and live sensor readings including a one-click `Refresh SGP30` soft-reset control. The **IoT & Alerts** tab simplifies deployment to a single `Device Name` identifier (`lab_main_s3`), displays live MQTT Broker and Node-RED Telegram Bot badges, configures optional periodic summary timers, and lists fleet bot commands.

The **System Update** tab supports manual `.bin` upload as well as one-click Remote GitHub OTA built automatically via GitHub Actions CI/CD into dual 4 MB application partitions (`app0` and `app1`), backing up `config.json` to RAM across filesystem flashes so credentials persist seamlessly. Critically, the `/update` endpoint enforces a strict **HTTP 403 Forbidden safety interlock** whenever the device is not in `STATE_NORMAL`, making it impossible to accidentally reboot the node during an active chemical leak or fire.

## 3.7 Decoupled Cloud Backend, Fleet Telegram Hub, and Web Dashboard

The cloud infrastructure separates message brokering, alert logic, time-series storage, and browser presentation so each service can be updated or scaled independently without interrupting safety monitoring.

### 3.7.1 Azure Docker Microservices and Cloudflare Zero Trust Tunnel

All backend services run inside Docker Compose on a Microsoft Azure Linux virtual machine (`Standard_B2ats_v2`, 2 vCPUs, 1 GiB RAM plus 2 GiB swap, Ubuntu 24.04 LTS). Rather than opening raw firewall ports on the public internet, an outbound-only Cloudflare Zero Trust Tunnel (`cloudflared`) exposes encrypted TLS 1.3 subdomains under `ikmaliman.my`, protecting administrative Node-RED and InfluxDB interfaces with One-Time Password (OTP) access control. Figure 3.17 depicts the complete cloud microservices and security topology.

![Figure 3.17: Decoupled Azure Docker cloud architecture and Cloudflare Zero Trust security topology.](figures/generated/diag_cloud_security.png)

Eclipse Mosquitto 2.0 authenticates all ESP32 boards using a single shared, least-privilege fleet account (`esp32_fleet`) enforced by topic Access Control Lists (ACLs): nodes may only write to their own telemetry, boot, online, health, OTA, and alert topics and read their command topic (`+/cmd`). Adding future laboratory rooms requires zero server configuration changes. Table 3.9 defines the complete Fleet MQTT topic contract.

Table 3.9: Fleet MQTT Topic Contract Between ESP32 Nodes and Node-RED

| Direction | MQTT Topic | Retain | Payload and Operational Purpose |
| :--- | :--- | :-: | :--- |
| ESP -> Cloud | `<node>/telemetry` | No | Sensor readings, state (0-4), radar `presence_type`, `distance_cm`, optional `via: lora_gateway` |
| ESP -> Cloud | `<node>/boot` | Yes | LAN IP, board model, SSID, RSSI, FW/FS version, LoRa status; triggers Telegram online notice |
| ESP -> Cloud | `<node>/online` | Yes | `"online"` on connect; MQTT Last Will (LWT) automatically publishes `"offline"` on power/link drop |
| ESP -> Cloud | `<node>/health` | No | Live chip temp, free heap, RSSI, uptime, and Gateway LoRa packet counter on `/health` request |
| ESP -> Cloud | `<node>/ota/status` | No | Real-time GitHub OTA status (`checking`, `up_to_date`, `downloading`, `success`, `blocked`) |
| ESP -> Cloud | `<node>/alert` | No | Embedded GUI test messages and optional periodic summary reports |
| Cloud -> ESP | `<node>/cmd` | No | Fleet commands (`health`, `ota`, `reboot`) dispatched from Telegram or Admin web dashboard |
| Cloud -> All ESP | `nodered/telegram/status` | Yes | `"connected"` or `"offline"` status driving the live Telegram indicator on every ESP32 portal |

### 3.7.2 Node-RED Split Routing and Centralized Fleet Telegram Hub

Node-RED 4.0 acts as the backend orchestration engine across four dedicated flow tabs shown in Figure 3.18.

![Figure 3.18: Deployed Node-RED backend flows across all four functional tabs.](figures/generated/grid_nodered_flows.png)

Incoming telemetry undergoes split routing. Path 1 forwards every 1 Hz packet directly to WebSocket `/ws/telemetry` so live web dashboards animate smoothly during hazards. Path 2 passes data through a 10-second rate limiter before writing to InfluxDB v2 (`lab_safety` bucket) to prevent database disk bloat during prolonged emergency bursts.

Path 3 applies a Report-by-Exception (RBE) state-change filter before triggering the **Centralized Fleet Telegram Hub** and **Firebase Cloud Messaging (FCM)** HTTP v1 browser push alerts. Hosting one single Telegram Bot inside Node-RED instead of running separate bot libraries on each ESP32 eliminates Telegram HTTP `409 Conflict` polling collisions, prevents duplicate messages, reclaims 50 to 70 KB of RAM per microcontroller, and supports interactive fleet commands (`/nodes`, `/status`, `/sensors`, `/health`, `/ota`, `/help`) across unlimited boards.

### 3.7.3 Live Netlify Web Dashboard and Role-Based Administration

The frontend web application (`iotdashboard.ikmaliman.my`) is built using modular Vanilla HTML5, CSS3, and ES6 JavaScript (zero build overhead) deployed directly to Netlify CDN. It implements two user roles: **Guest** (public read-only access requiring zero login to monitor live gauges, radar status, interactive Chart.js Compare graphs with crosshair ruler, historical tables, safety alert drawer, and multi-sheet SheetJS `.xlsx` Excel exports) and **Admin** (authenticated via Clerk `@clerk/clerk-js@5` and verified server-side on Node-RED using RS256 JWKS JSON Web Tokens). Administrators can auto-discover new online boards from the MQTT fleet registry, manage room tabs globally, and trigger safe remote OTA updates.

## 3.8 Modern Engineering Tool Usage Analysis (PO5)

Completing a dual-node hardware, embedded firmware, cloud microservices, and web platform required selecting, mastering, and adapting a broad modern engineering toolchain. In practice, every modern tool introduces both strong benefits and real technical constraints. Table 3.10 evaluates each engineering tool used in this project, documenting the exact constraints encountered and the custom engineering workarounds created to overcome them.

Table 3.10: Evaluation of Modern Engineering Tools, Constraints, and Engineering Workarounds

| Modern Tool / Platform | Engineering Role | Key Benefits | Real Constraint Encountered | Custom Workaround / Technique Created |
| :--- | :--- | :--- | :--- | :--- |
| **EasyEDA Pro & JLCPCB** | Schematic capture & dual 2-layer PCB fabrication | Clean multi-rail routing, high reliability, low cost (RM 11.10 total for 2 PCBs) | Clone ESP32-S3 width variation (25.4 mm vs 22.86 mm) and OLED pin-order reversal | Designed dual alternate header footprints (`U1_R_ALT` and Option A/B OLED headers) directly on PCB |
| **Arduino IDE 2.3.11 + FreeRTOS + LittleFS** | Dual-core C++ embedded development & flash FS | Rapid driver ecosystem, deterministic task pinning, persistent config files | Writing to LittleFS temporarily halts CPU flash cache, risking Flame ISR watchdog crash | Built safe flash wrapper that detaches GPIO 4 ISR briefly during writes and backs up `config.json` to RAM during OTA |
| **Custom `WsClientBridge` + PubSubClient** | Encrypted MQTT over WebSockets (WSS :443) | Traverses strict campus firewalls blocking TCP 1883/8883 with TLS security | `PubSubClient` natively supports raw TCP sockets only, not WebSocket streams | Created custom C++ `WsClientBridge` `Client` adapter wrapping binary WebSocket frames with a 1 KB ring buffer |
| **GitHub Actions CI/CD** | Automated firmware & LittleFS `.bin` builds | Zero-touch compilation and version sync for remote fleet OTA updates | Risk of accidental mid-emergency reboot or redundant re-flashing | Added version-equality guard in `version.json` and enforced strict HTTP 403 `STATE_NORMAL` interlock on ESP32 |
| **Microsoft Azure VM + Docker Compose** | Self-hosted container backend (`B2ats_v2`) | Full data ownership, zero vendor lock-in, reproducible container stack | Student tier VM provides only 1 GiB physical RAM for 4 containers | Configured 2 GiB Linux swap file and strict per-container memory caps (Mosquitto 128M, Node-RED 384M, InfluxDB 512M) |
| **Cloudflare Zero Trust Tunnel** | Secure ingress & admin access control | Zero open public VM ports, automatic TLS 1.3, OTP login for Node-RED/InfluxDB | Requires WebSocket-friendly transport for MQTT brokers behind HTTPS edge | Configured Mosquitto WebSocket listener (`:8083 /mqtt`) paired with `wss://lab-mqtt.ikmaliman.my/mqtt` |
| **Node-RED 4.0 + InfluxDB v2.7** | Stream orchestration, TSDB & Telegram Hub | Visual low-code APIs, high-speed Flux time-series aggregation | Running Telegram bots on multiple ESP32s caused `409 Conflict` and RAM exhaustion | Created Centralized Fleet Telegram Hub on Node-RED with RBE filtering and 10 s InfluxDB rate limiting |
| **Netlify + Vanilla ES6 + Clerk + FCM** | Live web dashboard, auth & browser push | Zero build chain, instant CDN load, RS256 admin JWT, background push alerts | Foreground WebSocket and FCM push could pop duplicate hazard notifications | Built unified alert deduplication queue sharing event keys across WebSocket and FCM service worker |

As summarized in Table 3.10, the team did not merely apply off-the-shelf software passively. Instead, custom engineering bridges (such as `WsClientBridge`, dual-footprint PCB layouts, RAM-backed OTA persistence, containerized memory budgeting, and the centralized Fleet Telegram Hub) were created specifically to overcome real hardware, memory, and campus-network constraints.

## 3.9 Chapter Summary

This chapter detailed the complete engineering methodology behind the Smart Laboratory Safety Monitoring System. It connected 113 stakeholder survey responses directly to hardware selection, validated power and signal margins through quantitative engineering calculations, documented both fabricated custom PCBs, explained the dual-core FreeRTOS five-state fusion architecture, presented the decoupled Azure and Netlify cloud ecosystem, and evaluated how modern engineering tool constraints were resolved. Chapter 4 presents the experimental verification and performance results obtained from this built prototype.

---

# CHAPTER 4: RESULTS AND DISCUSSION

## 4.1 Power Rail Stability and Hardware Verification

Before executing full sensor fusion and wireless trials, every voltage rail on the soldered Main Node PCB was verified using a digital multimeter (XL830L) under live operating conditions. Confirming stable voltage regulation first ensures that sensors receive clean reference voltages and that the ESP32-S3 will not brown out when relays, fans, LEDs, or LoRa transmissions switch on.

Figure 4.1 shows the measured multimeter readings across the three primary power stages of the Main Node, and Table 4.1 compares each measured value against its engineering design target.

![Figure 4.1: Multimeter verification of Main Node regulated voltage rails (12.74 V, 5.12 V, and 3.30 V).](figures/generated/grid_power_rails.png)

Table 4.1: Measured Main Node Power Rail Stability Compared Against Design Targets

| Power Stage | Design Target | Measured Value | Deviation | Engineering Assessment |
| :--- | :---: | :---: | :---: | :--- |
| Main DC Adapter Input (`J_DC_IN`) | 12.0 V (+/-10%) | 12.74 V | +0.74 V (+6.2%) | Healthy regulated headroom well within LM2596S 40 V limit |
| LM2596S Primary Buck Output | 5.10 V (+/-0.10 V) | 5.12 V | +0.02 V (+0.4%) | Intentional slight headroom prevents 5 V rail droop under load |
| Isolated AMS1117 LoRa Rail | 3.30 V (+/-0.05 V) | 3.30 V | 0.00 V (0.0%) | Exact target voltage; zero instability during 120 mA RF bursts |

As confirmed in Table 4.1, the isolated AMS1117 regulator maintained an exact 3.30 V output with zero observable drift, while the LM2596S output held steadily at 5.12 V. Throughout repeated state transitions involving dual exhaust fans, the ultrasonic atomizer, buzzer, and WS2812B LEDs, the ESP32-S3 experienced zero brownout resets, validating the star-ground multi-rail design described in Section 3.5.

## 4.2 Individual Sensor Functional Validation

Each sensing subsystem was tested individually using controlled physical stimuli prior to full state-machine integration. Testing sensors one by one verifies proper bus addressing, correct polarity, and realistic physical sensitivity.

### 4.2.1 BME280 Temperature and Humidity Response

To verify thermal and moisture sensitivity, the BME280 sensor was exposed to a controlled localized heat source while monitoring live readings on the SH1106 OLED display. Figure 4.2 presents the recorded OLED state before and after thermal exposure.

![Figure 4.2: BME280 temperature and humidity verification before and after controlled thermal exposure.](figures/test_bme280.png)

During ambient baseline conditions, the BME280 measured 32.9 C and 63.1% relative humidity (`ST0: NORMAL`). Upon applying controlled heat, the reading increased smoothly by +3.7 C to 36.6 C, while relative humidity dropped by 6.6 percentage points to 56.5%. This inverse humidity shift aligns directly with psychrometric physics: as air temperature rises at constant moisture content, relative humidity naturally decreases. These clean measurements confirm reliable 100 kHz I2C communication without bus noise.

### 4.2.2 SGP30 Volatile Organic Compound (TVOC and eCO2) Response

The SGP30 gas sensor was evaluated using a safe laboratory VOC vapor stimulus (alcohol vapor) placed near the front sensor vent. Figure 4.3 captures the before-and-after sensor transition on the OLED screen.

![Figure 4.3: SGP30 TVOC and eCO2 response to controlled VOC vapor exposure.](figures/test_sgp30_stimulus.png)

In clean ambient room air, the SGP30 reported a stable baseline of 126 ppb TVOC and 400 ppm eCO2 (`ST0: NORMAL`). Immediately upon introducing concentrated VOC vapor, TVOC climbed rapidly to the sensor full-scale ceiling of 60,000 ppb and eCO2 exceeded 4,082 ppm, automatically triggering `ST2: CRITICAL (TOXIC LEAK)` on Core 1. Once the vapor dispersed under exhaust fan ventilation, readings returned smoothly toward ambient baseline levels.

### 4.2.3 HLK-LD2410C 24 GHz mmWave Radar Occupancy Validation

To verify the advantage of mmWave radar over conventional PIR motion sensors, a test occupant first moved in front of the enclosure and then sat completely still at a measured distance. Figure 4.4 displays the resulting OLED radar classifications.

![Figure 4.4: HLK-LD2410C radar classification comparing active movement (30 cm) and stationary presence (82 cm).](figures/test_radar_presence.png)

During active motion, the radar reported `Radar: Moving 30cm`. When the occupant stopped moving and remained seated, the system transitioned accurately to `Rad: Stationary 82cm` rather than dropping to empty. This proves that the 24 GHz radar reliably tracks stationary or potentially fainted laboratory personnel using subtle chest micro-motion while maintaining complete visual privacy.

### 4.2.4 IR Flame Sensor and False-Alarm Glitch Rejection

To test optical flame sensitivity and verify false-alarm immunity, a controlled flame source was presented briefly in front of the top-mounted IR sensor without raising room temperature above 45 C or elevating TVOC above 500 ppb. Figure 4.5 shows the hardware LED trigger and corresponding OLED response.

![Figure 4.5: Controlled IR flame trigger demonstrating automatic State 4 sensor glitch isolation.](figures/test_flame_controlled.png)

Before exposure, the flame module digital output LED remained off (`Flm: 0`, `ST0: NORMAL`, `T: 32.3 C`, `TVOC: 28 ppb`). When exposed to isolated infrared light, the module DO indicator lit up immediately and triggered the GPIO 4 hardware interrupt (`Flm: 1`). Because ambient temperature (32.3 C) and TVOC (0 ppb) confirmed the absence of actual combustion heat or smoke, Core 1 accurately classified the event as `ST4: SENSOR GLITCH`, locked all alarm actuators off, and prevented a false laboratory evacuation.

Table 4.2 summarizes the verified test outcomes across all four individual sensor subsystems.

Table 4.2: Summary of Individual Sensor Functional Validation Results

| Sensor Subsystem | Baseline Reading | Stimulus Reading | Observed Behavior | Verification Status |
| :--- | :--- | :--- | :--- | :---: |
| BME280 (I2C `0x76`) | 32.9 C, 63.1% RH | 36.6 C, 56.5% RH | +3.7 C rise with expected -6.6% RH psychrometric drop | Pass |
| SGP30 (I2C `0x58`) | 126 ppb TVOC, 400 ppm eCO2 | 60,000 ppb TVOC, >4,082 ppm eCO2 | Rapid ceiling surge triggering `ST2: CRITICAL` | Pass |
| HLK-LD2410C (UART1) | `Moving 30 cm` | `Stationary 82 cm` (and `417 cm` in room test) | Accurate 3-state target classification (`none/moving/stationary`) | Pass |
| IR Flame (GPIO 4 ISR) | `Flm: 0` (LED OFF) | `Flm: 1` (LED ON, 32.3 C, 0 ppb) | Instant ISR detection safely isolated as `ST4: SENSOR GLITCH` | Pass |

## 4.3 Five-State Sensor Fusion and Local Actuator Validation

After confirming each sensor independently, the complete five-state sensor fusion matrix was tested end to end on the assembled Main Node enclosure and verified simultaneously on the live Netlify web dashboard.

### 4.3.1 Physical Prototype State Verification (States 0 to 4)

Figure 4.6 displays the physical Main Node enclosure during live verification of all five safety states, showing both the SH1106 OLED status lines and the corresponding WS2812B LED indicator colors.

![Figure 4.6: Physical prototype verification across all five sensor fusion safety states (States 0 to 4).](figures/generated/grid_states_physical.png)

Table 4.3 records the exact OLED telemetry values and physical actuator states observed across all five tests shown in Figure 4.6.

Table 4.3: Observed Physical Enclosure Readings and Verified Actuator Outputs (States 0 to 4)

| Tested State | Measured OLED Readings | LED Output | Exhaust Fan | Atomizer | Buzzer | Result |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **State 0: Normal** | T: 32.7 C, H: 65.3%, TVOC: 95 ppb, Flm: 0, Moving 66 cm | Solid Green | OFF | OFF | OFF | Pass |
| **State 1: Warning** | T: 32.9 C, H: 64.7%, TVOC: 795 ppb, Flm: 0, Moving 63 cm | Solid Yellow | **ON** | OFF | Beep 2x / 2 s | Pass |
| **State 2: Critical** | T: 32.8 C, H: 65.1%, TVOC: 29,849 ppb, CO2: 5,106 ppm, Flm: 0 | Flashing Yellow | **ON (Full)** | OFF | Beep 2x / 1 s | Pass |
| **State 3: Emergency Fire** | T: 32.7 C, H: 65.4%, TVOC: 7,419 ppb, CO2: 2,148 ppm, Flm: 1 | Flashing Red | **FORCED OFF** | **ON (Mist)** | Continuous ON | Pass |
| **State 4: Sensor Glitch** | T: 32.6 C, H: 65.3%, TVOC: 96 ppb, CO2: 400 ppm, Flm: 1 | Solid Blue | OFF (Locked) | OFF (Locked) | OFF (Muted) | Pass |

Every state transition matched the firmware logic in Table 3.8 with zero conflicting actuator outputs. In particular, State 3 demonstrated the critical fire-safety interlock cleanly: when both optical flame (`Flm: 1`) and high combustion VOC/smoke (`7,419 ppb`) were detected simultaneously, the Main Node instantly shut down the exhaust fans (preventing oxygen supply to flames), turned on the ultrasonic mist atomizer, flashed red LEDs, and sounded the continuous evacuation buzzer. Conversely, in State 4 (`Flm: 1` with clean air `96 ppb` and normal temperature `32.6 C`), the controller illuminated solid blue and suppressed all false alarms.

### 4.3.2 Live Web Dashboard State Synchronization

To confirm that remote laboratory monitors see identical real-time status and actuator states without delay, the Netlify web dashboard (`iotdashboard.ikmaliman.my`) was observed across all five safety states over live WebSocket streaming (`/ws/telemetry`). Figures 4.7 and 4.8 present the synchronized dashboard views for States 0 to 3 and State 4.

![Figure 4.7: Live Netlify web dashboard displaying synchronized telemetry and actuator badges for States 0 to 3.](figures/Web%20Dashboard%20(State%200-3).png)

![Figure 4.8: Live Netlify web dashboard displaying State 4 (Sensor Glitch / False Alarm) with locked actuators.](figures/Web%20Dashboard%20(State%204).png)

The dashboard dynamically adapted both its status banners and publishing cadence indicators: during State 0 (`25.4 C`, `42 ppb TVOC`) and State 4 (`24.9 C`, `55 ppb TVOC`), the badge confirmed `Periodic (3 min avg)` operation, whereas during States 1 (`720 ppb`), 2 (`1,850 ppb`), and 3 (`54.6 C`, `1,420 ppb`, `Flame DETECTED`), it switched immediately to `Real-Time Burst (1 Hz)` with matching read-only actuator indicators (`EXHAUST FAN FORCED OFF`, `SPRINKLER / ATOMIZER ON (SUPPRESSING)`).

## 4.4 Cloud Pipeline, Historical Analytics, and Remote Fleet Control

### 4.4.1 Azure Docker Resource Efficiency and MQTT Security

A key engineering objective was running the full cloud backend reliably on a low-memory student virtual machine (`Standard_B2ats_v2`, 1 GiB physical RAM plus 2 GiB swap). Figure 4.9 shows live container telemetry collected via `docker stats --no-stream` and `free -h` on the Azure Linux host (with public and client IP addresses redacted for security).

![Figure 4.9: Azure virtual machine Docker container resource utilization and memory profile (IPs redacted).](figures/generated/redacted_docker_azure.png)

Table 4.4 summarizes the exact observed CPU and memory footprint of each containerized microservice.

Table 4.4: Measured Azure VM Container Resource Consumption (`Standard_B2ats_v2`)

| Container Service | CPU Usage | Measured Memory / Limit | Memory % of Limit | Stability Assessment |
| :--- | :---: | :---: | :---: | :--- |
| `lab_nodered` (Node-RED 4.0) | 0.05% | 77.63 MiB / 384 MiB | 20.22% | Highly efficient; handles MQTT, REST, WS, Telegram & FCM |
| `lab_influxdb` (InfluxDB v2.7) | 0.04% | 72.90 MiB / 512 MiB | 14.24% | Stable time-series ingestion with 10 s rate limiting |
| `lab_cloudflared` (Zero Trust) | 0.20% | 19.57 MiB / 128 MiB | 15.29% | Encrypted TLS 1.3 tunnel with minimal overhead |
| `lab_mosquitto` (Mosquitto 2.0) | 0.03% | 1.97 MiB / 128 MiB | 1.54% | Ultra-lightweight authenticated broker with topic ACLs |
| **Total Stack Overhead** | **0.32%** | **172.07 MiB / 837 MiB VM** | **~20.6% of RAM** | **433 MiB RAM + 1.7 GiB Swap free; disk only 11.0% used** |

Combined CPU utilization across all four containers averaged just 0.32%, consuming only 172.07 MiB of container memory and leaving 433 MiB of physical RAM and 1.7 GiB of swap free. This confirms high headroom for scaling to dozens of additional laboratory boards without upgrading the VM tier.

To verify broker authentication and live JSON schema integrity, Figure 4.10 displays live `mosquitto_sub` inspection on the broker container (with password redacted). An initial test with an invalid password was immediately rejected (`Connection Refused: not authorised`), confirming active access control, followed by verified JSON streaming on `lab_main_s3/telemetry` containing all 12 expected fields (`node`, `state`, `temp`, `humidity`, `pressure`, `tvoc`, `eco2`, `flame`, `presence`, `presence_type`, `distance_cm`, and `uptime_s`).

![Figure 4.10: Eclipse Mosquitto authentication rejection test and verified live telemetry stream (password redacted).](figures/generated/redacted_mqtt_broker.png)

### 4.4.2 InfluxDB Storage, Interactive Analytics, and Admin Fleet Discovery

Figure 4.11 confirms continuous time-series ingestion inside the InfluxDB v2 `lab_safety` bucket (`lab_telemetry` measurement), showing distinct TVOC spikes logged during controlled hazard tests while normal operation remains compact.

![Figure 4.11: InfluxDB v2 Data Explorer verifying structured time-series persistence in the lab_safety bucket.](figures/InfluxDB.png)

On the web frontend, Figure 4.12 demonstrates the synchronized **Historical Sensor Line Graph** (operating in 3-sensor normalized Compare Mode across Temperature, Humidity, and Pressure over 1 hour with 186 points) paired with the searchable, paginated **Historical Sensor Data Table** (190 rows showing exact Malaysia Time timestamps and color-coded `S0 NORMAL` badges).

![Figure 4.12: Interactive three-sensor Compare Mode historical graph and synchronized telemetry table.](figures/Historical%20Line%20and%20Table.png)

To support routine university safety audits and incident reporting (requested by 41.3% of surveyed staff), Figure 4.13 verifies one-click multi-sheet Excel (`.xlsx`) workbook export powered by SheetJS, producing clean `Telemetry` and `Summary` sheets with both Malaysia Time (`MYT`) and ISO UTC timestamps. Figure 4.14 confirms authenticated **Admin Room Management**, automatically discovering both live boards (`lab_main_s3` on `192.168.0.29`, FW `v2.0` and `lab_gateway_xiao` on `192.168.0.157`, FW `v1.3`) directly from Node-RED's MQTT fleet registry.

![Figure 4.13: Multi-sheet Excel (.xlsx) telemetry export modal and generated spreadsheet output.](figures/Excel%20Export.png)

![Figure 4.14: Authenticated Clerk Admin modal showing auto-discovered ESP32 fleet devices.](figures/Admin%20Room%20Management.png)

### 4.4.3 Multi-Channel Emergency Alerting and Interactive Fleet Commands

Emergency alerts were validated simultaneously across Telegram and desktop browser push notifications (Firebase Cloud Messaging). Figure 4.15 captures the four distinct Telegram alert templates dispatched automatically by Node-RED's RBE state-change filter for States 1, 2, 3, and 4, displaying exact sensor readings, flame status, human radar presence with distance in cm, and Malaysia Time timestamps.

![Figure 4.15: Automated Telegram hazard alerts triggered across States 1, 2, 3, and 4 with radar occupancy context.](figures/Hazard%20Alert%20(State%201-4).png)

Notice how including radar occupancy (`Moving (95 cm)`, `Stationary / Still (80 cm)`, `Stationary / Still (145 cm)`, `No Target (Empty)`) inside every alert gives laboratory responders immediate life-safety context before approaching the room. Simultaneously, Figure 4.16 verifies native Google Chrome FCM background push delivery (`Lab Safety Alert: CRITICAL (SEVERE TOXIC LEAK)` from `iotdashboard.ikmaliman.my`) even when the user is browsing another tab.

![Figure 4.16: Real-time Google Chrome browser push notification delivered via Firebase Cloud Messaging (FCM).](figures/Browser%20FCM%20Push.png)

Finally, Figure 4.17 confirms full bidirectional remote fleet management through the centralized Telegram Bot across all six operational commands: `/help`, `/nodes` (listing both online boards with IPs, FW/FS versions, and Wi-Fi RSSI `-42 dBm` / `-49 dBm`), `/status`, `/sensors`, `/health`, and `/ota lab_main_s3` (which queried the GitHub release repository and verified the strict same-version guard: `System is already up to date (Firmware v2.0, LittleFS v1.6)`).

![Figure 4.17: Verified interactive Fleet Telegram Bot management commands across both ESP32 nodes.](figures/generated/grid_telegram_fleet.png)

## 4.5 LoRa Emergency Failover and End-to-End Latency Benchmark

### 4.5.1 Wi-Fi Outage Simulation and 433 MHz LoRa Fallback Proof

To address the top concern raised by 84.8% of surveyed laboratory staff (Wi-Fi outages disabling alerts), the primary Wi-Fi connection on the Main Node was intentionally disabled during live operation. Immediately upon detecting Wi-Fi/MQTT disconnection, Core 0 routed telemetry over SPI to the 433 MHz LoRa SX1278 transceiver, which transmitted the compact JSON packet (`Sync Word 0xF3`, CRC enabled) to the independent Seeed Studio XIAO ESP32C3 Gateway Node.

Figure 4.18 verifies successful failover on both the Netlify web dashboard and the Telegram Fleet Bot simultaneously.

![Figure 4.18: Verified 433 MHz LoRa fallback delivery during Wi-Fi outage showing RSSI -71 dBm on dashboard and Telegram.](figures/LoRa%20Activated.png)

As seen in Figure 4.18, the web dashboard automatically flagged `Wi-Fi Down (LoRa)` and displayed `433 MHz LoRa Fallback (-71 dBm)`, while Telegram delivered the complete environmental and radar payload (`Temperature: 31.1 C`, `Humidity: 67.7%`, `TVOC: 499 ppb`, `Stationary / Still (417 cm)`) explicitly tagged with `Route: lora_gateway (RSSI -71 dBm)`. An RSSI of -71 dBm indicates a strong indoor radio link with over 40 dB of fade margin above the SX1278 receiver sensitivity floor (typically around -120 dBm at standard spreading factors).

### 4.5.2 End-to-End Response Latency and Literature Benchmark Comparison

Response times were evaluated across all three critical safety paths: local edge actuation on Core 1, primary Wi-Fi cloud alerting, and 433 MHz LoRa failover alerting. Figure 4.19 and Table 4.5 compare these measured values directly against the project design target (`< 5.0 s`) and the published laboratory safety benchmark by Qin et al. (2025) [10].

![Figure 4.19: Measured end-to-end latency compared against project target and published literature benchmark.](figures/generated/diag_latency_benchmark.png)

Table 4.5: Measured System Response Latency vs. Design Targets and Published Benchmark

| Communication / Actuation Path | Design Target | Measured Latency | Benchmark Comparison | Evaluation Result |
| :--- | :---: | :---: | :--- | :---: |
| Local Edge Actuation (Core 1 GPIO / ISR) | < 1.0 s | **~0.0 s (Instant)** | Faster than Qin et al. [10] (0.3 to 5.5 s) | **Exceeds Target** |
| Primary Wi-Fi WSS MQTT -> Dashboard & Telegram | < 5.0 s | **0.5 s** | 10x faster than 5.0 s project target | **Exceeds Target** |
| 433 MHz LoRa Fallback -> XIAO Gateway -> Telegram | < 5.0 s | **1.0 s** | 5x faster than 5.0 s target; faster than [10] max (5.5 s) | **Exceeds Target** |

Achieving instantaneous local actuation (0 s), 0.5 s Wi-Fi cloud alerting, and 1.0 s LoRa fallback alerting confirms that separating Core 1 hardware execution from Core 0 networking and running a lean containerized Azure backend produces consistent sub-second to one-second emergency response well inside the 5.0 s requirement.

## 4.6 Hardware and Software Troubleshooting Summary

During prototype integration, five real engineering issues were uncovered and systematically resolved. Documenting these faults demonstrates practical engineering problem-solving and explains several permanent safeguards built into the final PCB and firmware. Table 4.6 summarizes each issue, its root cause, and the verified solution.

Table 4.6: Engineering Issues Encountered During Prototype Development and Verified Fixes

| Issue Observed | Root Cause Identified | Permanent Engineering Fix Applied |
| :--- | :--- | :--- |
| Active buzzer stayed dimly ON when ESP32 GPIO was HIGH | Low-level trigger PNP transistor buzzer powered from 5 V cannot switch fully OFF with a 3.3 V GPIO HIGH signal (V_BE = 1.7 V forward bias) | Powered buzzer module strictly from the **3.3 V rail** so 3.3 V GPIO HIGH yields 0 V across V_BE, turning it cleanly OFF |
| Gateway ESP32-C3 failed to boot reliably with LoRa attached | Default SPI pins overlapped ESP32-C3 boot strapping pins (GPIO 2, 8, 9), causing random bootloader traps | Remapped custom SPI bus to strapping-safe pins `SPI.begin(4, 5, 6, 7)` (`D2-D5`, `RST=D1`, `DIO0=D10`) on the custom PCB |
| Multiple ESP32 boards caused Telegram `409 Conflict` & low RAM | Simultaneous on-chip `UniversalTelegramBot` polling conflicted on one Bot Token and consumed 50-70 KB TLS RAM per MCU | Migrated all Telegram logic to a **Centralized Fleet Telegram Hub** in Node-RED, freeing RAM and supporting unlimited nodes |
| SGP30 locked at `0 ppb / 400 ppm` after long power-off periods | Loading stale/corrupted saved MOX baselines from `/baseline.txt` skewed on-chip baseline compensation | Implemented versioned `v2:` baseline validation, automatic stale purge, and a one-click `Refresh SGP30` GUI reset button |
| Raw TCP MQTT (port 1883) blocked on university Wi-Fi | Campus network firewalls restrict non-HTTP ports, preventing standard `PubSubClient` broker connections | Built custom `WsClientBridge` wrapping MQTT over TLS WebSockets (`wss://lab-mqtt.ikmaliman.my:443`) via Cloudflare Tunnel |

## 4.7 Evaluation Against Project Objectives

To confirm that no requirement was left unproven, Table 4.7 maps each of the three project objectives from Chapter 1 directly against the experimental evidence presented in this chapter.

Table 4.7: Objective-by-Objective Verification Matrix

| Project Objective | Key Verification Evidence in Chapter 4 | Target Met? |
| :--- | :--- | :---: |
| **Objective 1:** Design and fabricate dual-node custom PCB hardware with multi-rail isolation and 4 sensor types | Custom Main (82x142 mm) and Gateway (40x68 mm) PCBs built; rails measured at 12.74 V, 5.12 V, 3.30 V (Table 4.1); all 4 sensors verified individually (Table 4.2); total cost RM 301.66 | **Achieved** |
| **Objective 2:** Develop dual-core FreeRTOS 5-state fusion firmware, decoupled cloud backend, and live dashboard with Telegram & FCM alerts | All 5 states verified on hardware and dashboard (Tables 4.3, Figs. 4.6-4.8); Azure Docker stack ran at 0.32% CPU / 172 MiB RAM (Table 4.4); InfluxDB, Excel export, Clerk Admin, Telegram Fleet Hub, and FCM verified (Figs. 4.11-4.17) | **Achieved** |
| **Objective 3:** Validate Wi-Fi/LoRa failover reliability and alert latency under 5.0 seconds | LoRa 433 MHz failover verified during Wi-Fi outage at -71 dBm (Fig. 4.18); measured latencies achieved 0 s local, 0.5 s Wi-Fi, and 1.0 s LoRa fallback against 5.0 s limit (Table 4.5, Fig. 4.19) | **Achieved** |

## 4.8 Chapter Summary

Experimental verification confirmed that the fabricated prototype satisfies all three project objectives with substantial engineering margins. Power rails remained rock-solid under actuator load, all four sensor subsystems responded accurately to physical stimuli, all five sensor fusion states and safety interlocks executed deterministically without false alarms, the Dockerized Azure backend operated efficiently under 1 GiB RAM, and emergency failover over 433 MHz LoRa delivered alerts in 1.0 s when Wi-Fi was disabled. Chapter 5 examines the safety, social, legal, patent, copyright, and environmental sustainability aspects of this engineering design.
