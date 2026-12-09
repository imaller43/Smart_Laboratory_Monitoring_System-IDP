# Cloud Backend (Eclipse Mosquitto 2.0 + Node-RED 4.0 + InfluxDB v2.7 + Cloudflare Tunnel)

**Owner:** Cloud Backend Engineer  
**Domain:** `ikmaliman.my` (Cloudflare Zero Trust Tunnel)  
**Host:** Microsoft Azure `Standard B2ats v2` (2 vCPUs, 1 GiB RAM + 2 GB Swap, `Ubuntu 24.04 LTS`)

---

## Folder Structure

```text
backend/
├── docker-compose.yml       # Mosquitto 2.0, InfluxDB 2.7, Node-RED 4.0, cloudflared
├── .env.example             # Environment & secrets template (copy to .env)
├── SETUP_AZURE.md           # Full step-by-step Azure VM + Cloudflare deployment runbook
├── mosquitto/
│   ├── mosquitto.conf       # TCP :1883 + WebSocket :8083 (/mqtt), auth & ACL enabled
│   └── acl.conf             # Least-privilege MQTT topic ACL rules
├── nodered/
│   ├── Dockerfile           # Node-RED 4.0 + InfluxDB v2, Telegram & firebase-admin (FCM)
│   ├── settings.js          # /admin isolation, adminAuth, dynamic CORS, FCM helper
│   └── flows.json           # 4-tab flow: Telemetry/Alerts, REST API, Simulator, Fleet Telegram Hub
├── scripts/
│   ├── init-secrets.sh      # Generates gitignored Mosquitto passwd & Node-RED creds from .env
│   └── backup.sh            # Exports InfluxDB v2 bucket + configs into backups/
└── .gitignore
```

---

## Quick Start (Azure VM or Local Docker)

See **[SETUP_AZURE.md](./SETUP_AZURE.md)** for full Azure `Standard B2ats v2`, 2 GB swap, Docker, Cloudflare Zero Trust, Telegram, and Firebase FCM instructions.

```bash
cd backend
cp .env.example .env
nano .env                       # Fill in Cloudflare token, passwords, tokens, CORS_ORIGIN
bash scripts/init-secrets.sh    # Generates gitignored Mosquitto passwd & Node-RED credentials
docker compose up -d --build
docker compose ps
```

> **Never commit** `.env`, `mosquitto/passwd`, `nodered/flows_cred.json`, or `nodered/secrets/firebase-service-account.json` (all already blocked by `.gitignore`).

---

## Subdomain Routing (`ikmaliman.my`)

| Subdomain | Target | Access Control |
| :--- | :--- | :--- |
| `wss://lab-mqtt.ikmaliman.my/mqtt` | `mosquitto:8083` | Mosquitto Username/Password (`esp32_fleet`) + Least-Privilege Topic ACL |
| `https://lab-api.ikmaliman.my/api/*` | `nodered:1880` | Dynamic CORS (`CORS_ORIGIN` in `.env`) for Netlify Frontend |
| `wss://lab-api.ikmaliman.my/ws/telemetry` | `nodered:1880` | Real-time 1 Hz live telemetry WebSocket for Netlify Frontend |
| `https://lab-nodered.ikmaliman.my/admin` | `nodered:1880` | Cloudflare Zero Trust Access (OTP) + Node-RED `adminAuth` |
| `https://lab-influx.ikmaliman.my` | `influxdb:8086` | Cloudflare Zero Trust Access (OTP) + InfluxDB v2 Login |

---

## Frontend API & WebSocket Contract (for Netlify Dashboard)

Base URL: **`https://lab-api.ikmaliman.my`**

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/ws/telemetry` | `WSS` | Real-time JSON telemetry stream (1 Hz during hazards, 3 min during normal state) |
| `/api/health` | `GET` | Backend health, MQTT/Telegram/Clerk/FCM status, active `nodes`, and `fleetNodes` registry |
| `/api/latest` | `GET` | Latest cached sensor snapshot (optional `?node=lab_main_s3`) |
| `/api/history?range=1h` | `GET` | Aggregated InfluxDB v2 time-series (`range`: `15m`, `1h`, `6h`, `24h`, `3d`, `5d`, `7d`, `30d`; optional `&node=lab_main_s3`) |
| `/api/alerts?range=7d&limit=50` | `GET` | Historical non-normal safety events (`state > 0`) from InfluxDB v2 (`range`: `1h`, `6h`, `24h`, `3d`, `5d`, `7d`, `30d`; optional `&node=lab_main_s3`) |
| `/api/rooms` | `GET` | Public list of configured dashboard room/device tabs (persisted in Node-RED `file` context) |
| `/api/rooms` | `POST` | Add a dashboard room tab (`{ "node": "lab_room2_s3", "label": "Chemistry Lab 2", "location": "Level 2" }`; requires Admin Clerk Bearer JWT or `X-API-Key`) |
| `/api/rooms/:id` | `PUT` / `DELETE` | Update or remove a dashboard room tab (requires Admin Clerk Bearer JWT or `X-API-Key`; InfluxDB history is never deleted) |
| `/api/auth/verify` | `GET` / `POST` | Verify Admin Clerk Bearer JWT (`Authorization: Bearer <token>`) or `X-API-Key` |
| `/api/fcm/register` | `POST` | Subscribe a browser FCM token to push alerts (`{ "token": "<fcm_token>" }`) |
| `/api/fcm/unregister` | `POST` | Unsubscribe a browser FCM token (`{ "token": "<fcm_token>" }`) |
| `/api/ota/trigger` | `POST` | Publish `<node>/cmd` (`{"cmd":"ota"}`) or `esp32/ota_trigger` (requires Admin Clerk Bearer JWT or `X-API-Key` + `STATE_NORMAL` safety interlock) |

### Telemetry JSON Payload Format
```json
{
  "node": "lab_main_s3",
  "state": 0,
  "state_label": "NORMAL",
  "temp": 25.4,
  "humidity": 56.8,
  "pressure": 1011.2,
  "tvoc": 42,
  "eco2": 415,
  "flame": 0,
  "presence": true,
  "presence_type": "moving",
  "distance_cm": 118,
  "uptime_s": 3600,
  "received_at": "2026-11-27T08:55:00.000Z"
}
```
> **`presence_type` enum:** `"none"` (lab empty, `distance_cm: 0`), `"moving"` (active movement), or `"stationary"` (still human / fainted / breathing). Backwards-compatible with older payloads that omit `presence_type` (falls back to `presence ? "moving" : "none"`). `GET /api/history` aggregates numeric fields only (`fn: mean`), while `presence_type` is stored in InfluxDB v2 and exposed via `/ws/telemetry`, `GET /api/latest`, `GET /api/alerts`, Telegram, and FCM.

---

## Centralized Fleet Telegram Hub & MQTT Topic Contract

All Telegram messaging (hazard alerts, recovery notices, boot-up LAN IP notifications, offline Last-Will alerts, OTA progress, periodic/test reports, and interactive commands) is handled centrally by **one single Telegram Bot on Node-RED** (`node-red-contrib-telegrambot`, pre-installed in `nodered/Dockerfile`).

* **Why centralized on Node-RED:** Eliminates Telegram `409 Conflict` polling collisions across multiple boards, removes duplicate alerts, and frees ~50–70 KB of RAM + TLS overhead on every ESP32 (especially critical on the single-core XIAO ESP32C3). Overhead on Azure `Standard_B2ats_v2` is negligible (~5–15 MB RAM, < 0.5% vCPU).
* **Scalable Fleet Identity (`esp32_fleet`):** All ESP32 boards authenticate to Mosquitto using one shared, least-privilege fleet account (`esp32_fleet` + `MQTT_ESP32_FLEET_PASS`). Each board identifies itself dynamically via its GUI **`Device Name`** (`<node>`, e.g., `lab_main_s3`, `lab_gateway_xiao`, `lab_room2_s3`). Adding new boards requires **zero** Mosquitto password/ACL edits on Azure.

### Fleet MQTT Topic Contract

| Direction | MQTT Topic | Retain | Payload / Purpose |
| :--- | :--- | :-: | :--- |
| **Node-RED → All ESPs** | `nodered/telegram/status` | **Yes** | `"connected"` when Node-RED Telegram bot is active, `"not_configured"` if token/chatId missing, or `"offline"` via Node-RED LWT. Drives the live **Telegram Bot Connected / Disconnected** indicator on every ESP32 GUI. |
| **ESP → Node-RED** | `<node>/telemetry` | No | Sensor telemetry JSON (`node`, `state`, `temp`, `humidity`, `pressure`, `tvoc`, `eco2`, `flame`, `presence`, `presence_type`: `"none" \| "moving" \| "stationary"`, `distance_cm`, `uptime_s`, plus optional `via: "lora_gateway"` & `lora_rssi`). Triggers RBE hazard/recovery Telegram + FCM alerts, InfluxDB writes, and WebSocket push. |
| **ESP → Node-RED** | `<node>/boot` | **Yes** | Published immediately upon MQTT connect (`{"node":"lab_main_s3","board":"ESP32-S3-N16R8","ip":"192.168.1.50","ssid":"LabWiFi","rssi":-58,"fw":1.4,"fs":1.3,"lora_ready":true}`). Node-RED caches boot info and sends a Telegram **Node Online + LAN IP** notification. |
| **ESP → Node-RED** | `<node>/online` | **Yes** | `"online"` published on connect; MQTT **Last Will & Testament (LWT)** automatically publishes `"offline"` if a board loses power or network. Node-RED tracks live fleet status and sends an offline Telegram warning. |
| **ESP → Node-RED** | `<node>/health` | No | Live health JSON (`{"node":"...","ip":"...","chip_temp":41.2,"free_heap_kb":185,"free_psram_kb":8120,"rssi":-60,"cpu_mhz":240,"uptime_s":3600,"fw":1.4,"fs":1.3,"lora_ready":true,"lora_rx_count":12,"lora_rssi":-72}`) published in reply to `<node>/cmd`. |
| **ESP → Node-RED** | `<node>/ota/status` | No | Live Remote GitHub OTA progress/result JSON (`{"node":"...","status":"checking|up_to_date|downloading|success|failed|blocked","message":"..."}`). Node-RED forwards OTA status updates to Telegram. |
| **ESP → Node-RED** | `<node>/alert` | No | GUI **Send Test Message** or per-node **`Alert Every`** periodic report (`{"node":"...","type":"test|periodic","message":"..."}`). Always forwarded to Telegram by Node-RED. |
| **Node-RED → ESP** | `<node>/cmd` | No | Fleet commands dispatched from Telegram or REST API (`{"cmd":"health"}`, `{"cmd":"ota"}`, `{"cmd":"reboot"}`). *(Legacy `esp32/ota_trigger` and `esp32/gateway_ota_trigger` remain supported during transition.)* |

### Unified Node-RED Telegram Bot Commands (1 Bot for Entire Fleet)

All incoming commands must verify `msg.payload.chatId == TELEGRAM_CHAT_ID` before executing:

| Command | Node-RED Behavior |
| :--- | :--- |
| `/nodes` | Lists all known boards from the boot/online registry with `online`/`offline` status, last-known LAN IP, board type, and FW/FS versions. |
| `/status [node]` | Returns current safety state (0–4), actuator / LoRa RX status, and LAN IP from Node-RED's cache (defaults to `lab_main_s3` or shows fleet summary). |
| `/sensors [node]` | Returns latest cached Temperature, Humidity, Pressure, TVOC, eCO2, IR Flame, and Radar Presence/Distance. |
| `/health [node]` | Publishes `{"cmd":"health"}` to `<node>/cmd` (or all online nodes) and relays live `<node>/health` JSON responses to Telegram. |
| `/ota <node>` | Publishes `{"cmd":"ota"}` to `<node>/cmd` (enforcing `STATE_NORMAL` safety interlock on Main Node) and streams `<node>/ota/status` replies back to Telegram. |
| `/help` | Displays the fleet command reference. |

### Mosquitto Least-Privilege Fleet ACL (`mosquitto/acl.conf`)

```text
# 1. Node-RED backend service: full pub/sub access
user nodered_backend
topic readwrite #

# 2. Scalable ESP32 Fleet account (Main Node, Gateway Node, and future boards)
user esp32_fleet
topic write +/telemetry
topic write +/boot
topic write +/online
topic write +/health
topic write +/ota/status
topic write +/alert
topic read +/cmd
topic read nodered/telegram/status
topic read esp32/ota_trigger
topic read esp32/gateway_ota_trigger
```

---

## Backend Agent Implementation Checklist (Fleet Telegram Upgrade)

When implementing the Centralized Fleet Telegram Hub on the backend, complete these items in order:

1. **`backend/nodered/flows.json`:**
   * Configure the Mosquitto broker node (`cfg_mqtt_broker`) with a Last Will on `nodered/telegram/status` (`"offline"`, retained) and publish retained `"connected"` (or `"not_configured"` if `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` are empty) on startup.
   * Add a **Fleet Telegram Bot & Device Registry** tab using `node-red-contrib-telegrambot` (authorized strictly against `TELEGRAM_CHAT_ID`):
     * Subscribe to `+/boot`, `+/online`, `+/health`, `+/ota/status`, and `+/alert`.
     * Maintain `global.get('fleetNodes')` mapping each `<node>` to `{ board, ip, ssid, rssi, fw, fs, lora_ready, online, last_seen }`.
     * Forward boot-up LAN IP notifications, offline LWT alerts, OTA progress/results, and GUI test/periodic alerts to Telegram.
     * Implement `/nodes`, `/status [node]`, `/sensors [node]`, `/health [node]`, `/ota <node>`, and `/help` handlers (publishing `{"cmd": ...}` to `<node>/cmd`).
2. **`backend/mosquitto/acl.conf`:** Replace `lab_main_s3` / `lab_gateway_mini` rules with the `esp32_fleet` ACL block above.
3. **`backend/.env.example`, `backend/scripts/init-secrets.sh`, & `backend/SETUP_AZURE.md`:**
   * Replace `MQTT_ESP32_MAIN_*` / `MQTT_ESP32_GATEWAY_*` with `MQTT_ESP32_FLEET_USER=esp32_fleet` and `MQTT_ESP32_FLEET_PASS`.
   * Update `init-secrets.sh` to generate the `esp32_fleet` entry in `mosquitto/passwd` and seed the Telegram bot credential if needed.
   * Document the live Telegram Fleet Bot commands in `SETUP_AZURE.md`.
4. **Azure VM Rollout (Once Backend PR Is Merged):**
   ```bash
   cd ~/IDP-Research && git pull origin main
   cd backend && nano .env   # Add MQTT_ESP32_FLEET_USER=esp32_fleet, MQTT_ESP32_FLEET_PASS, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
   bash scripts/init-secrets.sh --force && docker compose restart mosquitto nodered
   ```
