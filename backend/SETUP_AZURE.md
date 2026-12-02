# Microsoft Azure Cloud Backend Deployment & Operations Runbook (`ikmaliman.my`)

Complete setup, upgrade, and day-to-day operations guide for **Eclipse Mosquitto 2.0** (`esp32_fleet`), **InfluxDB v2.7**, **Node-RED 4.0** (**Centralized Fleet Telegram Hub** + REST/WebSocket API + FCM), and **Cloudflare Zero Trust Tunnel** on a **Microsoft Azure `Standard B2ats v2` (2 vCPUs, 1 GiB RAM)** Linux VM.

> **Expected RAM Usage:** ~540–620 MB active out of 1,024 MiB physical RAM (~400+ MB free headroom) + 2 GB swapfile as OOM safety net.

---

## Step 1 — Provision the Azure VM (`Standard B2ats v2`)

1. Open [Azure Portal](https://portal.azure.com) → **Virtual machines → Create → Azure virtual machine**.
2. **Basics tab:**
   - **Resource group:** Create new (e.g., `rg-idp-lab-safety`)
   - **Virtual machine name:** `lab-safety-backend`
   - **Region:** **`Southeast Asia` (Singapore)** or **`Malaysia West`** *(lowest latency for Malaysia)*
   - **Availability options:** `No infrastructure redundancy required`
   - **Security type:** `Standard` *(or `Trusted launch` default)*
   - **Image:** **`Ubuntu Server 24.04 LTS - x64 Gen2`**
   - **Size:** **`Standard_B2ats_v2`** *(2 vCPUs, 1 GiB memory — Free Services eligible)*
   - **Authentication type:** **SSH public key** (Username: `azureuser`, Generate new key pair → **Download private key** when prompted!)
   - **Inbound port rules:** Allow selected ports → check **ONLY `SSH (22)`** *(do NOT open HTTP 80, HTTPS 443, 1883, 8083, 1880, or 8086 — Cloudflare Tunnel connects outbound!)*.
3. **Disks tab:**
   - **OS disk size:** **64 GiB** (`P6` / `E6` Standard SSD LRS — Azure Free Tier includes up to 2 × 64 GiB Standard SSDs).
   - **OS disk type:** **Standard SSD (locally-redundant storage)** *(recommended over Standard HDD so the 2 GB swapfile and InfluxDB writes stay snappy)*.
4. **Networking tab:** Keep defaults (creates VNet, Subnet, Public IP, and NSG with SSH 22 only).
5. **Management tab:** Set **Enable auto-shutdown** to **Off** if you want 24/7 monitoring (or verify under **VM → Operations → Auto-shutdown** later).
6. Click **Review + create → Create** and save the `.pem` SSH private key.

---

## Step 2 — Initial Ubuntu Server Setup (Timezone, 2 GB Swap, Docker & Firewall)

SSH into your Azure VM:
```bash
chmod 600 ~/Downloads/lab-safety-backend_key.pem
ssh -i ~/Downloads/lab-safety-backend_key.pem azureuser@<YOUR_AZURE_PUBLIC_IP>
```

### 2.1 Update OS & Set Malaysia Timezone
```bash
sudo apt update && sudo apt upgrade -y
sudo timedatectl set-timezone Asia/Kuala_Lumpur
```

### 2.2 Create a 2 GB Swapfile on the OS Disk (Persistent Across Reboots)
*(Note: `B2ats v2` has no temporary ephemeral disk, so `/swapfile` on the Standard SSD OS disk persists across Stop/Start.)*
```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
sudo tee /etc/sysctl.d/99-memory-tuning.conf > /dev/null <<'EOF'
vm.swappiness=10
vm.vfs_cache_pressure=50
EOF
sudo sysctl --system
free -h
```

### 2.3 Install Docker Engine + Docker Compose Plugin (Auto-Start on Boot)
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
sudo systemctl enable docker containerd
newgrp docker
docker --version && docker compose version
```

### 2.4 Enable Global Docker Log Rotation
```bash
sudo tee /etc/docker/daemon.json > /dev/null <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF
sudo systemctl restart docker
```

### 2.5 Enable Host Firewall (`ufw`) — SSH Only
```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw --force enable
sudo ufw status
```

---

## Step 3 — Configure Cloudflare Zero Trust Tunnel (`ikmaliman.my`)

Create a **new dedicated tunnel** (separate from any Raspberry Pi tunnel):

1. Open **Cloudflare Zero Trust Dashboard → Networks → Tunnels → Create a tunnel**.
2. Choose **Cloudflared** and name it **`azure-lab-safety`**.
3. Copy the **Docker Tunnel Token** (the long string starting with `eyJh...` after `--token `) — you will paste this into `backend/.env` in Step 4.
4. Add these **5 Published application** routes (Cloudflare's single **Service URL** field requires `http://` and **Path** uses regex starting with `^/`):

| # | Subdomain | Domain | Path (optional) | Service URL |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `lab-mqtt` | `ikmaliman.my` | `^/mqtt` | `http://mosquitto:8083` |
| 2 | `lab-api` | `ikmaliman.my` | `^/api` | `http://nodered:1880` |
| 3 | `lab-api` | `ikmaliman.my` | `^/ws` | `http://nodered:1880` |
| 4 | `lab-nodered` | `ikmaliman.my` | *(leave blank)* | `http://nodered:1880` |
| 5 | `lab-influx` | `ikmaliman.my` | *(leave blank)* | `http://influxdb:8086` |

> **Why `lab-api.ikmaliman.my/admin` is automatically blocked (404):**
> Cloudflare Tunnel automatically appends a built-in `404` catch-all at the bottom of every tunnel, so any path on `lab-api.ikmaliman.my` that does not match `^/api` or `^/ws` returns `404` automatically—no separate `HTTP_STATUS` route is needed.

### Lock Down Admin UIs with Cloudflare Zero Trust Access
Go to **Zero Trust → Access → Applications → Add an application → Self-hosted** and create Access policies (e.g., **Allow → Emails: your team emails**, using One-Time PIN) for these **two admin subdomains ONLY**:
- `lab-nodered.ikmaliman.my` *(open at `https://lab-nodered.ikmaliman.my/admin`)*
- `lab-influx.ikmaliman.my`

> **CRITICAL:** Do **NOT** put Cloudflare Access login on `lab-mqtt.ikmaliman.my` (ESP32 cannot complete browser OTP login — Mosquitto `esp32_fleet` password + ACL protects it) or on `lab-api.ikmaliman.my` (Netlify browser `fetch()`/`WebSocket` must reach it directly).

---

## Step 4 — Clone Project, Configure `.env` & Launch Stack

On your Azure VM:
```bash
git clone <YOUR_REPO_URL> ~/IDP-Research
cd ~/IDP-Research/backend
cp .env.example .env
```

Generate strong random secrets (copy these into `.env`):
```bash
echo "INFLUXDB_ADMIN_TOKEN=$(openssl rand -hex 32)"
echo "NODERED_CREDENTIAL_SECRET=$(openssl rand -hex 24)"
echo "API_ADMIN_KEY=$(openssl rand -hex 20)"
```

Edit `.env`:
```bash
nano .env
```
Fill in:
- `CLOUDFLARE_TUNNEL_TOKEN` (from Step 3)
- Mosquitto credentials:
  - `MQTT_NODERED_USER=nodered_backend` + strong `MQTT_NODERED_PASS`
  - `MQTT_ESP32_FLEET_USER=esp32_fleet` + strong `MQTT_ESP32_FLEET_PASS` *(shared across Main Node, XIAO Gateway, and any future boards)*
- InfluxDB password & token (`INFLUXDB_ADMIN_PASSWORD`, `INFLUXDB_ADMIN_TOKEN`)
- Node-RED admin password & secret (`NODERED_ADMIN_PASSWORD`, `NODERED_CREDENTIAL_SECRET`)
- `CORS_ORIGIN` (add your Netlify domain, e.g., `https://your-site.netlify.app,http://localhost:5173`)
- `FRONTEND_DASHBOARD_URL` (your Netlify domain)
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` (from Step 5A — or leave blank initially)

Generate hashed Mosquitto passwords + Node-RED credentials (`cfg_mqtt_broker`, `cfg_influx_v2`, `cfg_telegram_bot`) and launch all 4 containers:
```bash
bash scripts/init-secrets.sh
docker compose up -d --build
docker compose ps
```

Wait ~20–30 seconds until `lab_mosquitto`, `lab_influxdb`, and `lab_nodered` show `(healthy)` and `lab_cloudflared` shows `Up`.

---

## Step 5 — Configure Centralized Fleet Telegram Hub & Firebase FCM

### 5A. Centralized Fleet Telegram Bot (1 Single Bot on Node-RED)
All boards share **one single Telegram Bot** hosted inside Node-RED (`node-red-contrib-telegrambot`), authorized strictly against `TELEGRAM_CHAT_ID`. Node-RED publishes a retained status on `nodered/telegram/status` (`"connected"`, `"not_configured"`, or `"offline"` via LWT) so every ESP32 Admin GUI shows a live Telegram connection badge.

1. Message `@BotFather` on Telegram → `/newbot` → copy the **Bot Token**.
2. Start a chat with your bot (or add it to your lab safety group) and retrieve your **Chat ID** via `https://api.telegram.org/bot<TOKEN>/getUpdates` (or `@userinfobot`).
3. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `backend/.env`.
4. Re-seed `flows_cred.json` and recreate Node-RED so both the env vars and `cfg_telegram_bot` token load:
   ```bash
   cd ~/IDP-Research/backend
   bash scripts/init-secrets.sh --force
   docker compose up -d nodered
   ```
5. *(Optional polish in `@BotFather`)* Run `/setcommands` in `@BotFather`, select your bot, and paste this menu so Telegram shows autocomplete hints:
   ```text
   nodes - List all registered ESP32 boards, online status & LAN IPs
   status - Show lab safety state & fleet status (optional: /status <node>)
   sensors - Show latest Temp, Humidity, TVOC, eCO2, Flame & Radar readings
   health - Request live chip temp, heap, RSSI & uptime (/health [node])
   ota - Trigger Remote GitHub OTA (/ota <node>, STATE_NORMAL enforced)
   help - Show available Fleet Bot commands
   ```

#### Interactive Fleet Telegram Commands Reference
| Command | Behavior |
| :--- | :--- |
| `/nodes` | Lists all boards in Node-RED's `fleetNodes` registry with `Online`/`Offline`, board model, LAN IP, FW/FS versions, RSSI, and last-seen time (MYT). |
| `/status [node]` | Returns current safety state (0–4), actuator/LoRa status, and LAN IP from cache (defaults to fleet overview). |
| `/sensors [node]` | Returns latest cached Temperature, Humidity, Pressure, TVOC, eCO2, IR Flame, Radar Presence/Distance, and optional LoRa fallback route. |
| `/health [node]` | Publishes `{"cmd":"health"}` to `<node>/cmd` (or all online boards if omitted) and relays live `<node>/health` JSON replies to Telegram. |
| `/ota <node>` | Enforces `STATE_NORMAL` safety interlock, publishes `{"cmd":"ota"}` to `<node>/cmd`, and streams `<node>/ota/status` updates back to Telegram. |
| `/help` | Displays the fleet command reference. |

**Automatic Push Alerts Sent by Node-RED:**
- **RBE Hazard & Recovery Alerts** (`+/telemetry`): State transitions `0 → 1/2/3/4` and recovery `>0 → 0` (includes LoRa Gateway RSSI if delivered via radio fallback).
- **Node Online + LAN IP** (`+/boot`): Fires on live ESP32 connect (skipped on retained replay during Node-RED restarts).
- **Node Offline Warning** (`+/online` LWT): Fires if any board unexpectedly loses power or Wi-Fi.
- **OTA Progress & Results** (`+/ota/status`): Streams `checking`, `up_to_date`, `downloading`, `success`, `failed`, or `blocked`.
- **ESP32 GUI Test & Periodic Reports** (`+/alert`): Forwards **Send Test Message** and **`Alert Every`** reports.

### 5B. Firebase Cloud Messaging (FCM HTTP v1 Browser Push)
1. In [Firebase Console](https://console.firebase.google.com/) → Select/create your project → **Project Settings → Service accounts → Generate new private key**.
2. Upload the downloaded `.json` file from your PC to the Azure VM:
   ```bash
   scp -i ~/Downloads/lab-safety-backend_key.pem ~/Downloads/*firebase-adminsdk*.json \
     azureuser@<YOUR_AZURE_PUBLIC_IP>:~/IDP-Research/backend/nodered/secrets/firebase-service-account.json
   ```
3. Lock permissions and restart Node-RED:
   ```bash
   chmod 600 ~/IDP-Research/backend/nodered/secrets/firebase-service-account.json
   cd ~/IDP-Research/backend && docker compose restart nodered
   docker logs lab_nodered --tail 30
   ```
   Look for: `[FCM] Firebase Admin SDK initialized cleanly (topic: lab-alerts).`

---

## Step 6 — Configure ESP32 Fleet (Main Node, XIAO Gateway & Future Boards)

Every ESP32 board authenticates with the **single shared `esp32_fleet` account** and identifies itself dynamically via its **Device Name** (`<node>`). Adding new rooms/boards requires **zero** Mosquitto or ACL changes on Azure.

Open each ESP32's LittleFS web portal (`http://<esp32-ip>/iot`), select **Cloud Broker**, and enter:

| Field | Main Node (`ESP32-S3-N16R8`) | LoRa Gateway (`Seeed Studio XIAO ESP32C3`) |
| :--- | :--- | :--- |
| **Device Name (`<node>`)** | `lab_main_s3` | `lab_gateway_xiao` |
| **Connection Mode** | `Cloud Broker` | `Cloud Broker` |
| **Protocol** | `WSS (WebSocket over TLS)` | `WSS (WebSocket over TLS)` |
| **Host** | `lab-mqtt.ikmaliman.my` | `lab-mqtt.ikmaliman.my` |
| **Port** | `443` | `443` |
| **WS Path** | `/mqtt` | `/mqtt` |
| **Username** | `esp32_fleet` | `esp32_fleet` |
| **Password** | `<MQTT_ESP32_FLEET_PASS>` | `<MQTT_ESP32_FLEET_PASS>` |

Click **Save** — within 5 seconds the MQTT and Telegram Bot status badges turn green, and your Telegram chat receives a **🟢 NODE ONLINE** message containing the board's LAN IP and FW/FS versions.

---

## Step 7 — End-to-End Verification Checklist

1. **Container Health & RAM Check:**
   ```bash
   docker compose ps
   docker stats --no-stream
   free -h
   ```
   Confirm all 4 containers are healthy and total container memory sits comfortably around ~350–500 MB.
2. **Public API Health Check:**
   ```bash
   curl -s https://lab-api.ikmaliman.my/api/health
   ```
   Confirm `"status": "ok"`, `"mqttConnected": true`, and `"telegramStatus": "connected"`.
3. **Editor Isolation Security Check (MUST return 404):**
   ```bash
   curl -I https://lab-api.ikmaliman.my/admin
   ```
   Expected: `HTTP/2 404`.
4. **Verify Retained `nodered/telegram/status` on Mosquitto:**
   ```bash
   set -a && source ~/IDP-Research/backend/.env && set +a
   docker exec lab_mosquitto mosquitto_sub -h 127.0.0.1 -u "$MQTT_ESP32_FLEET_USER" -P "$MQTT_ESP32_FLEET_PASS" -t 'nodered/telegram/status' -C 1 -W 3
   ```
   Expected output: `connected` *(or `not_configured` if Telegram env vars are blank)*.
5. **Simulate States & Fleet Events (No Hardware Needed):**
   - Open `https://lab-nodered.ikmaliman.my/admin` (sign in via Cloudflare Zero Trust OTP + Node-RED admin login).
   - Switch to Tab **`3. Test & Simulation`** and click:
     - **`Simulate Boot (lab_main_s3)`** & **`Simulate Boot (lab_gateway_xiao)`** → confirm Telegram receives both online + LAN IP notices.
     - **`Simulate State 3 (Emergency - Fire)`** → confirm Telegram hazard alert, FCM push (if configured), `GET /api/latest`, and `GET /api/alerts?range=1h`.
     - **`Simulate State 0 (Normal)`** → confirm Telegram recovery alert.
     - **`Simulate GUI Test Alert (lab_main_s3)`** → confirm Telegram test message arrives.
     - **`Simulate Offline LWT (lab_main_s3)`** → confirm Telegram offline warning arrives.
6. **Verify Interactive Telegram Commands:**
   - Send `/help`, `/nodes`, `/status`, `/sensors`, and `/health` in your authorized Telegram chat (`TELEGRAM_CHAT_ID`).
   - Test the OTA safety interlock: click **`Simulate State 3 (Emergency - Fire)`** in Tab 3, send `/ota lab_main_s3` → confirm Node-RED replies **🛡️ OTA BLOCKED — Safety Interlock**. Then click **`Simulate State 0 (Normal)`** and re-test `/ota lab_main_s3`.
7. **Schedule Weekly Automated Backups:**
   ```bash
   crontab -e
   # Add this line (runs every Sunday at 03:00 MYT):
   0 3 * * 0 cd /home/azureuser/IDP-Research/backend && bash scripts/backup.sh >> /home/azureuser/IDP-Research/backend/backups/backup.log 2>&1
   ```

---

## Step 8 — Upgrading an Existing Azure Deployment (Fleet Hub Rollout)

If your Azure VM is already running the older per-board (`lab_main_s3` / `lab_gateway_mini`) setup, run these exact commands to upgrade cleanly without re-cloning:

```bash
cd ~/IDP-Research
git pull origin main
cd backend
nano .env
# Replace MQTT_ESP32_MAIN_* / MQTT_ESP32_GATEWAY_* with:
#   MQTT_ESP32_FLEET_USER=esp32_fleet
#   MQTT_ESP32_FLEET_PASS=<your_strong_fleet_password>
# Confirm TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are filled in.

bash scripts/init-secrets.sh --force
docker compose up -d --force-recreate mosquitto nodered
docker compose ps
```

---

## Day-to-Day Operations & Debugging Cheat Sheet

Run inside `~/IDP-Research/backend` unless noted:

| Task | Command |
| :--- | :--- |
| **SSH into Azure VM** | `ssh -i ~/Downloads/<key>.pem azureuser@<AZURE_IP>` |
| **Pull updated `flows.json` / `settings.js`** | `git pull origin main && docker compose restart nodered` |
| **Apply `.env` changes (`CORS_ORIGIN`, Telegram)** | `bash scripts/init-secrets.sh --force && docker compose up -d nodered` |
| **Apply `mosquitto.conf`, `acl.conf`, or MQTT password** | `bash scripts/init-secrets.sh --force && docker compose up -d --force-recreate mosquitto nodered` |
| **Rebuild Node-RED after `Dockerfile` changes** | `docker compose up -d --build nodered` |
| **Push Node-RED UI edits back to GitHub** | `cd ~/IDP-Research && git add backend/nodered/flows.json && git commit -m "backend: update nodered flows" && git push origin main` |
| **Watch live logs** | `docker logs -f --tail 50 lab_nodered` *(or `lab_mosquitto`, `lab_influxdb`, `lab_cloudflared`)* |
| **Watch ALL live Fleet MQTT traffic** | `docker exec -it lab_mosquitto mosquitto_sub -h 127.0.0.1 -u nodered_backend -P '<MQTT_NODERED_PASS>' -t '#' -v` |
| **Manual InfluxDB + config backup** | `bash scripts/backup.sh` |
| **Check RAM / Swap / Disk** | `docker stats --no-stream && free -h && df -h /` |

### Quick URLs & External Testing Tools
- **Node-RED Flow Editor:** `https://lab-nodered.ikmaliman.my/admin`
- **InfluxDB v2 Data Explorer:** `https://lab-influx.ikmaliman.my`
- **Postman REST Endpoints:** `GET https://lab-api.ikmaliman.my/api/health`, `/api/latest`, `/api/history?range=1h`, `/api/alerts?range=7d`
- **Postman Live WebSocket:** `wss://lab-api.ikmaliman.my/ws/telemetry`
- **MQTTX Desktop Client (Raw MQTT over WSS):** `wss://lab-mqtt.ikmaliman.my:443/mqtt` using `nodered_backend` credentials, subscribe `#` or `+/telemetry`

---

## Troubleshooting Quick Reference

| Issue | Fix |
| :--- | :--- |
| Telegram bot doesn't respond to `/nodes` or `/help` | 1) Confirm `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` in `.env` (no quotes/spaces). 2) Re-run `bash scripts/init-secrets.sh --force && docker compose up -d nodered`. 3) Check `docker logs lab_nodered --tail 40` for `Unauthorized` or token errors. |
| ESP32 GUI shows Telegram Bot `not_configured` / `offline` | Check `nodered/telegram/status` using Step 7.4. Ensure `lab_nodered` is healthy and both `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` are set in `.env`. |
| ESP32 MQTT connects then drops or cannot publish | Confirm `mosquitto/acl.conf` matches `esp32_fleet` and re-run `bash scripts/init-secrets.sh --force && docker compose restart mosquitto`. Check `docker logs -f lab_mosquitto`. |
| Node-RED shows `InfluxDB unauthorized` | Run `bash scripts/init-secrets.sh --force && docker compose restart nodered`, or paste `INFLUXDB_ADMIN_TOKEN` into the `InfluxDB v2 (idp-lab)` config node. |
| Netlify frontend gets CORS error | Add exact Netlify URL (no trailing slash, e.g., `https://myapp.netlify.app`) to `CORS_ORIGIN` in `.env` and run `docker compose up -d nodered`. |
| Emergency local access if Cloudflare is down | SSH tunnel from your PC: `ssh -i <key>.pem -L 1880:127.0.0.1:1880 -L 8086:127.0.0.1:8086 azureuser@<AZURE_IP>` |
