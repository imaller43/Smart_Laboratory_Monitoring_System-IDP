# Smart Laboratory Monitoring System — Web Frontend

Real-time IoT web dashboard for the **Smart Laboratory Safety Monitoring System (IDP)** built with **modular Vanilla HTML5, CSS3, and ES6 JavaScript** (zero build step, zero local Node.js installation required) and designed for direct deployment on **Netlify**.

Connects directly to the decoupled cloud backend (`https://lab-api.ikmaliman.my` — Eclipse Mosquitto 2.0 + Node-RED 4.0 + InfluxDB v2.7 + Cloudflare Tunnel). See [`../backend/README.md`](../backend/README.md), [`../docs/BluePrint.md`](../docs/BluePrint.md), and [`../docs/firmware.md`](../docs/firmware.md) for full system specifications.

---

## Features

- **Locked Sticky Top Header:** Always visible on scroll with live **MQTT** and **DB** connection badges, live date & time, **Export Data (`.xlsx`)**, **Safety Alerts** drawer button, **Dark / Light Mode** toggle, and **Profile (Guest / Clerk Admin)** menu.
- **Two User Profiles (Guest & Admin via Clerk):**
  - **Guest (Default — No Login Required):** Open the dashboard link directly to monitor all configured room tabs, live sensors, actuators, historical graphs/tables (including Compare mode), Excel exports, and recent safety alerts.
  - **Admin (Authenticated via Clerk):** Sign in through the Header Profile menu (`@clerk/clerk-js@5`). Verified server-side by Node-RED via RS256 JWKS (`Authorization: Bearer <token>`). Admins can **add, rename, and remove room/device tabs** (synced globally across all Guest browsers via Node-RED persistent storage) and optionally **trigger Remote GitHub OTA** (subject to `STATE_NORMAL` safety interlock).
- **Scalable Multi-Room / Device Tabs:**
  - Auto-discovers online/offline ESP32 boards from Node-RED's `esp32_fleet` registry (`GET /api/health`) — or supports manual pre-registration by `Device Name` (`<node>`).
  - Displays live node metadata: online status, Wi-Fi MQTT vs. **433 MHz LoRa fallback** (`via` & `lora_rssi` dBm), publishing cadence (`3 min periodic` vs. `1 Hz emergency burst`), uptime, and last update timestamp (MYT).
- **Sensor Fusion Safety State Banner (`0–4`) & Read-Only Actuator Indicators:**
  - Displays live state (`NORMAL`, `WARNING`, `CRITICAL`, `EMERGENCY`, `SENSOR GLITCH`).
  - Read-only indicators for **Exhaust Fan**, **Sprinkler / Ultrasonic Atomizer**, **Active Buzzer**, and **ARGB LED (WS2812B)** — deterministically controlled by edge C++ fail-safe rules on the ESP32-S3.
- **Real-Time Sensor Presentation (Live WebSocket `/ws/telemetry` + `/api/latest`):**
  - **5 Theme-Aware Semi-Circular SVG Gauges** with dynamic threshold coloring: Temperature (`°C`), Humidity (`%`), Pressure (`hPa`), TVOC (`ppb`), and eCO2 (`ppm`).
  - **2 Live Detection Cards:** **IR Flame Sensor** (`CLEAR` / `DETECTED` / `GLITCH`) and **HLK-LD2410C mmWave Radar** (`presence_type`: `none` / `moving` / `stationary` + target distance bar `0–600 cm`).
- **Interactive Historical Line Graph (`GET /api/history`):**
  - Default sensor: **Temperature (`°C`)**, selectable across all 7 sensors via color-coded chips.
  - **Compare Mode:** Overlay up to **3 sensors** simultaneously (automatic Dual Y-Axis for 2 sensors; normalized `0–100%` range for 3 sensors with true physical values in tooltips).
  - **Moving Vertical Cursor Line / Ruler (Crosshair):** Tracks mouse/touch across the plot with highlighted intersection dots and a live X-axis timestamp tag.
  - Independent Time Range: **`15m`**, **`1H`** *(default)*, **`6H`**, **`24H`**.
- **Historical Data Table (`GET /api/history`):**
  - Default column: **Temperature (`°C`)**, with selectable sensor chips, **Compare** multi-column toggle, and **All Sensors** shortcut.
  - Independent Time Range: **`15m`**, **`1H`** *(default)*, **`6H`**, **`24H`**, sticky header, newest/oldest sort, threshold-colored badges, and pagination (`25 / 50 / 100` rows).
- **Excel (`.xlsx`) Export (SheetJS):**
  - Download formatted multi-sheet Excel workbooks (`Telemetry`, `Summary` Min/Avg/Max, and optional `Safety Alerts`) for **`Past 24H`**, **`Past 3 Days`**, **`Past 5 Days`**, **`Past 7 Days`**, or **`Past 30 Days`** (active room or all rooms).
- **Always-On Alerts, Browser Push (FCM) & Anti-Spam UX:**
  - Telegram alerts and Firebase Cloud Messaging (FCM HTTP v1) push alerts are strictly **always-on** Report-by-Exception (state transitions only — no mute/disable toggle).
  - Header bell opens the **Safety Alerts & Status** drawer with live **Telegram Fleet Bot** status, one-time **Enable Push** button for browser FCM notifications (`POST /api/fcm/register` + `firebase-messaging-sw.js`), and recent safety alerts.
  - Silent exponential backoff on WebSocket reconnects (`2s → 30s`, badge-only) and deduplicated, capped pop-out toasts (max 3 visible; foreground FCM shares the same deduplication key as WebSocket alerts so hazards never double-pop).

---

## Sensor Color Palette & Thresholds

| Sensor | Payload Key | Unique Accent (Dark / Light) | Threshold Coloring |
| :--- | :--- | :--- | :--- |
| **Temperature (`°C`)** | `temp` | `#22c55e` / `#16a34a` (Emerald) | `< 32°C` Safe · `32–45°C` Elevated · `≥ 45°C` Critical/Fire |
| **Humidity (`%`)** | `humidity` | `#38bdf8` / `#0284c7` (Sky Cyan) | `30–70%` Optimal · `25–30% / 70–80%` Advisory · `< 25% / > 80%` Warn |
| **Pressure (`hPa`)** | `pressure` | `#818cf8` / `#4f46e5` (Indigo) | `995–1025 hPa` Normal · `980–995 / 1025–1035` Advisory |
| **TVOC (`ppb`)** | `tvoc` | `#f59e0b` / `#d97706` (Amber) | `≤ 500` Safe · `501–1500` Warning (State 1) · `> 1500` Severe (State 2) |
| **eCO2 (`ppm`)** | `eco2` | `#14b8a6` / `#0d9488` (Teal) | `< 1000` Good · `1000–1999` Moderate · `≥ 2000` High |
| **IR Flame** | `flame` | `#ef4444` / `#dc2626` (Rose Red) | `0` Clear · `1` Detected (or Glitch ignored in State 4) |
| **mmWave Radar** | `presence_type`, `distance_cm` | `#c084fc` / `#9333ea` (Purple) | `none` (Empty) · `moving` (Active) · `stationary` (Still / Breathing) |

---

## Folder Structure

```text
frontend/
├── index.html                  # Sticky header, room bar, gauges, graph, table, modals & alerts drawer
├── style.css                   # Preserved dark/light slate palette + per-sensor accents & responsive layout
├── favicon.png                 # Browser tab & header brand icon
├── firebase-messaging-sw.js    # Firebase Cloud Messaging background push Service Worker (no fetch caching)
├── netlify.toml                # Netlify publish config & HTTP security/cache headers
├── README.md                   # This file
└── js/
    ├── config.js               # Backend URLs, Clerk/Firebase public config, sensor/threshold/actuator definitions
    ├── state.js                # Centralized application state store
    ├── api.js                  # REST client (public reads, FCM token register, Clerk Bearer JWT admin writes)
    ├── ws.js                   # Live /ws/telemetry WebSocket client with silent exponential backoff
    ├── notifications.js        # Anti-spam deduplicated toast queue & Safety Alerts drawer
    ├── fcm.js                  # Lazy-loaded Firebase Cloud Messaging Web Push registration & foreground dedupe
    ├── gauges.js               # Theme-aware SVG semi-circular gauges, Flame/Radar cards & actuator strip
    ├── charts.js               # Chart.js v4 line graph, Compare mode & moving vertical crosshair ruler
    ├── table.js                # Selectable/comparable historical table, sticky header, sort & pagination
    ├── export.js               # Lazy-loaded SheetJS (.xlsx) multi-sheet workbook exporter (24H / 3D / 5D / 7D / 30D)
    ├── admin.js                # ClerkJS loader, in-place SPA router, Admin role check, Room CRUD & OTA trigger
    └── app.js                  # Main application bootstrap, legacy SW cleanup & event coordinator
```

---

## Backend API & WebSocket Contract

Default base URL in `js/config.js`: **`https://lab-api.ikmaliman.my`**  
Live stream: **`wss://lab-api.ikmaliman.my/ws/telemetry`**

| Endpoint | Method | Auth | Used For |
| :--- | :--- | :--- | :--- |
| `/ws/telemetry` | `WSS` | Public | Real-time sensor updates across all boards |
| `/api/health` | `GET` | Public | MQTT/Telegram/Clerk status & `fleetNodes` discovery |
| `/api/latest?node=<id>` | `GET` | Public | Initial live snapshot on load / room switch |
| `/api/history?range=<r>&node=<id>` | `GET` | Public | Graph & Table (`15m`, `1h`, `6h`, `24h`) and Excel Export (`24h`, `3d`, `5d`, `7d`, `30d`) |
| `/api/alerts?range=<r>&limit=<n>` | `GET` | Public | Safety Alerts drawer & Excel Alerts sheet |
| `/api/fcm/register` | `POST` | Public | Subscribe browser FCM push token (`{ "token": "<fcm_token>" }`) to `lab-alerts` topic |
| `/api/rooms` | `GET` | Public | Shared dashboard room/device tabs |
| `/api/rooms` | `POST` | Admin | Add a new room/device tab (`Authorization: Bearer <clerk_jwt>`) |
| `/api/rooms/:id` | `PUT` / `DELETE` | Admin | Rename/update or remove a room tab (preserves InfluxDB history) |
| `/api/auth/verify` | `GET` / `POST` | Admin | Verify Clerk Admin JWT (`200` admin, `403` viewer, `401` invalid) |
| `/api/ota/trigger` | `POST` | Admin | Remote GitHub OTA trigger (enforces `STATE_NORMAL` interlock) |

> **Pinned CDN Libraries:** Chart.js `4.4.7`, SheetJS `xlsx` `0.18.5`, FontAwesome `6.4.0`, and `@clerk/clerk-js@5` (dynamically loaded only when `clerkPublishableKey` is set).

---

## Clerk Admin Authentication Setup

1. Create a free application in the **[Clerk Dashboard](https://dashboard.clerk.com/)**.
2. *(Recommended security step)* Go to **User & authentication → Restrictions → Sign-up mode** and set **Restricted** (invite-only) so random visitors cannot create accounts. Add your Admin user(s) under **Users → Create user**.
3. Copy your **Publishable Key** (`pk_test_...` for dev/preview or `pk_live_...` for custom domain) from **Configure → API Keys** and paste it into `frontend/js/config.js`:
   ```js
   clerkPublishableKey: 'pk_test_YOUR_PUBLISHABLE_KEY',
   ```
   > **Never** paste `CLERK_SECRET_KEY` (`sk_...`) into any frontend file.
4. Copy your Admin user's **User ID** (starts with `user_...` from **Users → click user**) and your **Frontend API domain** (e.g. `your-app.clerk.accounts.dev`), then add them to `backend/.env` on your Azure VM:
   ```dotenv
   CLERK_FRONTEND_API=your-app.clerk.accounts.dev
   CLERK_ADMIN_USER_IDS=user_2abc...,user_2def...
   CLERK_AUTHORIZED_PARTIES=https://your-site.netlify.app,http://localhost:8080
   CORS_ORIGIN=https://your-site.netlify.app,http://localhost:8080
   ```
   *(Alternatively, set `publicMetadata: { "role": "admin" }` on the Clerk user and add `{ "metadata": "{{user.public_metadata}}" }` under Clerk **Sessions → Customize session token**.)*
5. Redeploy Node-RED on the Azure VM (no Docker rebuild required):
   ```bash
   cd ~/IDP-Research && git pull origin main
   cd backend && docker compose up -d nodered
   ```

---

## Running Locally

> **Note:** ES Modules (`<script type="module">`) and Clerk **require HTTP/HTTPS** — do not open `index.html` directly via `file://`.

Use any static HTTP server inside `frontend/`:

```powershell
# VS Code: Right-click frontend/index.html -> "Open with Live Server"

# Or Python (if installed):
python -m http.server 8080

# Or Node (if installed):
npx serve .
```

Then open `http://localhost:8080`.

---

## Deploying to Netlify

1. Connect your GitHub repository in **Netlify → Add new site → Import an existing project**.
2. Set build settings:
   - **Base directory:** `frontend`
   - **Build command:** *(leave blank)*
   - **Publish directory:** `.` *(handled automatically by `frontend/netlify.toml`)*
3. Deploy and add your live Netlify URL (e.g., `https://your-site.netlify.app`) to:
   - `CORS_ORIGIN` and `CLERK_AUTHORIZED_PARTIES` in `backend/.env` on Azure VM, then `docker compose up -d nodered`.
   - Your **Clerk Dashboard** allowed origins / custom domain (`lab.ikmaliman.my` if using `pk_live_...`).

---

## Adding a New Room / ESP32 Board (Scalability Workflow)

1. Flash the new ESP32 board and open its LittleFS portal (`http://<esp32-ip>/iot`).
2. Enter a unique **Device Name** (e.g., `lab_room2_s3`) using the shared `esp32_fleet` MQTT credentials.
3. Power on the board — it automatically registers via `<node>/boot` and publishes `<node>/telemetry` to Azure Mosquitto (zero broker ACL changes needed).
4. Open the Web Dashboard, click **Profile → Admin Sign In (Clerk)**, click **`+ Add Room`**, select the auto-discovered board (or type its ID manually), give it a friendly Room Display Label, and save. All Guest browsers immediately see the new tab.
