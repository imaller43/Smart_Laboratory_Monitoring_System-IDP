// ============================================================================
//  Smart Laboratory Safety Monitoring System — Gateway Node
//  Hardware  : Seeed Studio XIAO ESP32C3 (Single-Core RISC-V, 4MB Flash)
//  Role      : 433 MHz LoRa SX1278 Fallback Receiver -> Azure WSS MQTT Hub
//  Pinout    : SCK=D2(4), MISO=D3(5), MOSI=D4(6), CS=D5(7),
//              RST=D1(3), DIO0=D10(10) — Strapping-Safe (docs/BluePrint.md)
//  MQTT Hub  : wss://lab-mqtt.ikmaliman.my:443/mqtt (esp32_fleet)
//  Toolchain : Arduino IDE 2.3.11 | Board: XIAO_ESP32C3
//              Partition Scheme: Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)
// ============================================================================

#include "FS.h"
#include "pins.h"
#include <ArduinoJson.h>
#include <ArduinoOTA.h>
#include <HTTPClient.h>
#include <LittleFS.h>
#include <LoRa.h>
#include <PubSubClient.h>
#include <SPI.h>
#include <Update.h>
#include <WebServer.h>
#include <WebSocketsClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>

#define FIRMWARE_VERSION 1.3f
float currentFsVersion = 1.1f;

// ─── Hardcoded Public Azure WSS MQTT Endpoint (Option 2 Security) ───────────
const char *MQTT_BROKER_HOST = "lab-mqtt.ikmaliman.my";
const int MQTT_BROKER_PORT = 443;
const char *MQTT_BROKER_PATH = "/mqtt";
const char *NODE_BOARD_MODEL = "Seeed Studio XIAO ESP32C3";

// ─── WebSocket Bridge for Cloud MQTT (WSS) ──────────────────────────────────
#define WSBRIDGE_RX_SIZE 1024
class WsClientBridge : public Client {
  WebSocketsClient &_ws;
  uint8_t _buf[WSBRIDGE_RX_SIZE];
  uint32_t _head = 0, _tail = 0;
  bool _connected = false;
  uint32_t _avail() const { return _head - _tail; }

public:
  explicit WsClientBridge(WebSocketsClient &ws) : _ws(ws) {}
  void push(const uint8_t *d, size_t n) {
    for (size_t i = 0; i < n && _avail() < WSBRIDGE_RX_SIZE - 1; i++)
      _buf[(_head + i) % WSBRIDGE_RX_SIZE] = d[i];
    _head += n;
  }
  void setConnected(bool c) {
    _connected = c;
    if (!c) {
      _head = _tail = 0;
    }
  }
  int connect(IPAddress, uint16_t) override { return (int)_connected; }
  int connect(const char *, uint16_t) override { return (int)_connected; }
  size_t write(uint8_t b) override { return write(&b, 1); }
  size_t write(const uint8_t *buf, size_t sz) override {
    _ws.sendBIN(buf, sz);
    return sz;
  }
  int available() override {
    if (!_avail())
      _ws.loop();
    return (int)_avail();
  }
  int read() override {
    unsigned long t = millis();
    while (!_avail()) {
      _ws.loop();
      if (millis() - t > 3000)
        return -1;
    }
    return _buf[_tail++ % WSBRIDGE_RX_SIZE];
  }
  int read(uint8_t *buf, size_t sz) override {
    int n = 0;
    while ((size_t)n < sz) {
      int b = read();
      if (b < 0)
        break;
      buf[n++] = (uint8_t)b;
    }
    return n;
  }
  int peek() override {
    if (!_avail())
      _ws.loop();
    return _avail() ? _buf[_tail % WSBRIDGE_RX_SIZE] : -1;
  }
  void flush() override {}
  void stop() override {
    _ws.disconnect();
    setConnected(false);
  }
  uint8_t connected() override { return _connected; }
  operator bool() override { return _connected; }
};

const char *const STATE_LABELS[5] = {
    "NORMAL", "WARNING (GAS LEAK)", "CRITICAL (TOXIC LEAK)",
    "EMERGENCY (FIRE)", "SENSOR GLITCH"};

struct OtaStatusMsg {
  char status[20];
  char message[180];
};

// ============================================================================
//  LORA RECEIVER & TELEMETRY TRACKING
// ============================================================================
bool loraReady = false;
uint32_t loraPacketCount = 0;
int lastLoraRssi = 0;
float lastLoraSnr = 0.0f;
unsigned long lastLoraRxMs = 0;

struct LastMainTelemetry {
  char node[32];
  uint8_t state;
  float temp;
  float humidity;
  float pressure;
  uint16_t tvoc;
  uint16_t eco2;
  bool flame;
  bool presence;
  uint16_t distance_cm;
  uint32_t uptime_s;
} lastTelemetry = {"lab_main_s3", 0,     25.0f, 55.0f, 1013.2f, 0,
                   400,           false, false, 0,     0};

// ============================================================================
//  NETWORK, FLEET MQTT, AUTH & PERIODIC ALERT CONFIGURATION
// ============================================================================
const char *AP_FALLBACK_SSID = "LabSafety-GW-Setup";
const char *AP_FALLBACK_PASS = "12345678";

char deviceName[32] = "lab_gateway_xiao";
char wifiSsid[64] = "";
char wifiPass[64] = "";
char mqttUser[33] = "esp32_fleet";
char mqttPass[65] = "";
uint32_t alertEveryVal = 0;
char alertEveryUnit[12] = "minutes"; // "seconds", "minutes", "hours"

struct UserAccount {
  char username[30];
  char password[30];
};
UserAccount users[5];
int userCount = 0;
char activeToken[33] = "";
char activeUser[30] = "admin";

WebSocketsClient wsClient;
WsClientBridge wsBridge(wsClient);
PubSubClient mqtt(wsBridge);
WebServer server(80);
QueueHandle_t otaStatusQueue = NULL;

char noderedTgStatus[24] = "offline";
unsigned long lastPeriodicAlertMs = 0;
unsigned long lastMqttRetry = 0;
const unsigned long mqttRetryInterval = 5000;
unsigned long lastWifiRetry = 0;
const unsigned long wifiRetryInterval = 30000;
bool wifiStaConnecting = false;
unsigned long wifiStaConnectStart = 0;
bool shouldReboot = false;
volatile bool otaRunning = false;
String lastOtaStatus = "";

// Forward declarations
void applyMqttTransport();
void wsEventHandler(WStype_t type, uint8_t *payload, size_t length);
void mqttCallback(char *topic, byte *payload, unsigned int length);
void publishBootNotice();
void publishHealthReport();
bool publishAlertMessage(const char *type, const String &message);
void publishOtaStatus(const char *status, const char *message);
void enqueueOtaStatus(const char *status, const String &message);
void triggerOTA();

// ============================================================================
//  HELPERS
// ============================================================================
uint32_t getAlertIntervalMs() {
  if (alertEveryVal == 0)
    return 0;
  if (strcmp(alertEveryUnit, "seconds") == 0)
    return alertEveryVal * 1000UL;
  if (strcmp(alertEveryUnit, "hours") == 0)
    return alertEveryVal * 3600000UL;
  return alertEveryVal * 60000UL;
}

void sanitizeDeviceName(const String &raw, char *dest, size_t destSize,
                        const char *fallback) {
  String cleaned = "";
  for (size_t i = 0; i < raw.length() && cleaned.length() < destSize - 1; i++) {
    char c = raw[i];
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
        (c >= '0' && c <= '9') || c == '_' || c == '-') {
      cleaned += c;
    }
  }
  if (cleaned.length() == 0)
    strlcpy(dest, fallback, destSize);
  else
    strlcpy(dest, cleaned.c_str(), destSize);
}

// ============================================================================
//  CONFIG LOAD / SAVE (LittleFS — Option 2 Credentials Persisted in config.json)
// ============================================================================
void loadConfig() {
  strlcpy(deviceName, "lab_gateway_xiao", sizeof(deviceName));
  wifiSsid[0] = '\0';
  wifiPass[0] = '\0';
  strlcpy(mqttUser, "esp32_fleet", sizeof(mqttUser));
  mqttPass[0] = '\0';
  alertEveryVal = 0;
  strlcpy(alertEveryUnit, "minutes", sizeof(alertEveryUnit));

  const char *cfgPath = LittleFS.exists("/config.json")
                            ? "/config.json"
                            : (LittleFS.exists("/config.example.json")
                                   ? "/config.example.json"
                                   : NULL);
  if (!cfgPath)
    return;

  File f = LittleFS.open(cfgPath, "r");
  if (!f)
    return;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  DynamicJsonDocument doc(2048);
#endif
  if (!deserializeJson(doc, f)) {
    sanitizeDeviceName(String(doc["deviceName"] | "lab_gateway_xiao"),
                       deviceName, sizeof(deviceName), "lab_gateway_xiao");
    strlcpy(wifiSsid, doc["wifiSsid"] | "", sizeof(wifiSsid));
    strlcpy(wifiPass, doc["wifiPass"] | "", sizeof(wifiPass));
    const char *u = doc["mqttUser"] | "esp32_fleet";
    strlcpy(mqttUser, strlen(u) > 0 ? u : "esp32_fleet", sizeof(mqttUser));
    strlcpy(mqttPass, doc["mqttPass"] | "", sizeof(mqttPass));
    alertEveryVal = constrain((int)(doc["alertEveryVal"] | 0), 0, 9999);
    const char *unit = doc["alertEveryUnit"] | "minutes";
    if (strcmp(unit, "seconds") == 0 || strcmp(unit, "minutes") == 0 ||
        strcmp(unit, "hours") == 0) {
      strlcpy(alertEveryUnit, unit, sizeof(alertEveryUnit));
    }
  }
  f.close();
}

void saveConfig() {
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  DynamicJsonDocument doc(2048);
#endif
  doc["deviceName"] = deviceName;
  doc["wifiSsid"] = wifiSsid;
  doc["wifiPass"] = wifiPass;
  doc["mqttUser"] = mqttUser;
  doc["mqttPass"] = mqttPass;
  doc["alertEveryVal"] = alertEveryVal;
  doc["alertEveryUnit"] = alertEveryUnit;

  File f = LittleFS.open("/config.json", "w");
  if (f) {
    serializeJsonPretty(doc, f);
    f.close();
  }
}

void loadUsers() {
  userCount = 1;
  strlcpy(users[0].username, "admin", sizeof(users[0].username));
  strlcpy(users[0].password, "admin123", sizeof(users[0].password));

  if (!LittleFS.exists("/users.json"))
    return;
  File f = LittleFS.open("/users.json", "r");
  if (!f)
    return;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<512> doc;
#endif
  if (!deserializeJson(doc, f) && doc.is<JsonArray>()) {
    int idx = 0;
    for (JsonObject u : doc.as<JsonArray>()) {
      if (idx >= 5)
        break;
      const char *uname = u["username"] | "";
      const char *upass = u["password"] | "";
      if (strlen(uname) > 0) {
        strlcpy(users[idx].username, uname, sizeof(users[idx].username));
        strlcpy(users[idx].password, upass, sizeof(users[idx].password));
        idx++;
      }
    }
    if (idx > 0)
      userCount = idx;
  }
  f.close();
}

void saveUsers() {
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
  JsonArray arr = doc.to<JsonArray>();
  for (int i = 0; i < userCount; i++) {
    JsonObject u = arr.add<JsonObject>();
    u["username"] = users[i].username;
    u["password"] = users[i].password;
  }
#else
  StaticJsonDocument<512> doc;
  JsonArray arr = doc.to<JsonArray>();
  for (int i = 0; i < userCount; i++) {
    JsonObject u = arr.createNestedObject();
    u["username"] = users[i].username;
    u["password"] = users[i].password;
  }
#endif
  File f = LittleFS.open("/users.json", "w");
  if (f) {
    serializeJsonPretty(doc, f);
    f.close();
  }
}

// ============================================================================
//  BACKUP / RESTORE CONFIGS ACROSS LITTLEFS OTA
// ============================================================================
String bk_config, bk_users;

void backupConfigs() {
  bk_config = "";
  bk_users = "";
  File f;
  if ((f = LittleFS.open("/config.json", "r"))) {
    bk_config = f.readString();
    f.close();
  }
  if ((f = LittleFS.open("/users.json", "r"))) {
    bk_users = f.readString();
    f.close();
  }
}

void restoreConfigs() {
  LittleFS.begin(true);
  File f;
  if (bk_config.length() > 0 && (f = LittleFS.open("/config.json", "w"))) {
    f.print(bk_config);
    f.close();
  }
  if (bk_users.length() > 0 && (f = LittleFS.open("/users.json", "w"))) {
    f.print(bk_users);
    f.close();
  }
}

// ============================================================================
//  REMOTE GITHUB OTA UPDATE (On-Demand via GUI, /ota Command, or MQTT Trigger)
// ============================================================================
void enqueueOtaStatus(const char *status, const String &message) {
  lastOtaStatus = message;
  if (otaStatusQueue != NULL) {
    OtaStatusMsg m;
    strlcpy(m.status, status, sizeof(m.status));
    strlcpy(m.message, message.c_str(), sizeof(m.message));
    xQueueSend(otaStatusQueue, &m, 0);
  }
}

bool downloadAndFlash(WiFiClientSecure *client, const String &url,
                      int command) {
  HTTPClient http;
  http.begin(*client, url);
  int httpCode = http.GET();
  bool success = false;
  if (httpCode == HTTP_CODE_OK) {
    if (command == U_SPIFFS)
      backupConfigs();
    int contentLength = http.getSize();
    if (Update.begin(contentLength, command)) {
      WiFiClient *stream = http.getStreamPtr();
      size_t written = Update.writeStream(*stream);
      if (written == (size_t)contentLength && Update.end() &&
          Update.isFinished()) {
        if (command == U_SPIFFS)
          restoreConfigs();
        success = true;
      }
    }
  }
  http.end();
  return success;
}

void performGitHubOTA() {
  enqueueOtaStatus("checking",
                   "Checking remote repository for Gateway updates...");

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) {
    enqueueOtaStatus("failed", "OTA failed: Out of memory.");
    return;
  }
  client->setInsecure();

  HTTPClient http;
  http.begin(*client, "https://raw.githubusercontent.com/imaller43/"
                      "Smart_Laboratory_Monitoring_System-IDP/main/firmware/"
                      "gateway_version.json");
  int httpCode = http.GET();
  if (httpCode != HTTP_CODE_OK) {
    enqueueOtaStatus("failed",
                     "Update check failed: Could not fetch firmware/gateway_version.json (HTTP " +
                         String(httpCode) + ").");
    http.end();
    delete client;
    return;
  }
  String payload = http.getString();
  http.end();

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<512> doc;
#endif
  if (deserializeJson(doc, payload)) {
    enqueueOtaStatus("failed",
                     "Update check failed: Invalid gateway_version.json format.");
    delete client;
    return;
  }

  float newFwVer = doc["firmware_version"] | FIRMWARE_VERSION;
  float newFsVer = doc["fs_version"] | currentFsVersion;
  String fwUrl = doc["firmware_url"] | "";
  String fsUrl = doc["fs_url"] | "";

  bool fwHasNewer =
      (newFwVer - FIRMWARE_VERSION) > 0.001f && fwUrl.length() > 0;
  bool fsHasNewer =
      (newFsVer - currentFsVersion) > 0.001f && fsUrl.length() > 0;

  // Same-version guard: do NOT overwrite if remote version is same or older
  if (!fwHasNewer && !fsHasNewer) {
    enqueueOtaStatus("up_to_date",
                     "System is already up to date (Firmware v" +
                         String(FIRMWARE_VERSION, 1) + ", LittleFS v" +
                         String(currentFsVersion, 1) + "). No update applied.");
    delete client;
    return;
  }

  bool rebootNeeded = false;

  if (fwHasNewer) {
    enqueueOtaStatus("downloading",
                     "Downloading Gateway firmware v" + String(newFwVer, 1) +
                         "...");
    if (downloadAndFlash(client, fwUrl, U_FLASH)) {
      enqueueOtaStatus("downloading",
                       "Gateway firmware updated to v" + String(newFwVer, 1) +
                           "!");
      rebootNeeded = true;
    } else {
      enqueueOtaStatus("failed", "Gateway firmware update failed.");
    }
  }

  if (fsHasNewer) {
    enqueueOtaStatus("downloading",
                     "Downloading Gateway LittleFS v" + String(newFsVer, 1) +
                         "...");
    if (downloadAndFlash(client, fsUrl, U_SPIFFS)) {
      enqueueOtaStatus("downloading",
                       "Gateway LittleFS updated to v" + String(newFsVer, 1) +
                           "!");
      rebootNeeded = true;
    } else {
      enqueueOtaStatus("failed", "Gateway LittleFS update failed.");
    }
  }

  delete client;

  if (rebootNeeded) {
    enqueueOtaStatus("success", "Update complete! Rebooting XIAO ESP32C3...");
    unsigned long waitStart = millis();
    while (otaStatusQueue && uxQueueMessagesWaiting(otaStatusQueue) > 0 &&
           millis() - waitStart < 2500) {
      delay(50);
    }
    delay(600);
    ESP.restart();
  }
}

void otaTask(void *pv) {
  performGitHubOTA();
  otaRunning = false;
  vTaskDelete(NULL);
}

void triggerOTA() {
  if (!otaRunning) {
    otaRunning = true;
    xTaskCreatePinnedToCore(otaTask, "OTATask", 8192, NULL, 1, NULL, 0);
  }
}

// ============================================================================
//  FLEET MQTT (WSS) & LORA PACKET FORWARDING
// ============================================================================
void applyMqttTransport() {
  mqtt.disconnect();
  wsBridge.setConnected(false);
  wsClient.disconnect();
  strlcpy(noderedTgStatus, "offline", sizeof(noderedTgStatus));

  mqtt.setClient(wsBridge);
  wsClient.beginSSL(MQTT_BROKER_HOST, MQTT_BROKER_PORT, MQTT_BROKER_PATH, "",
                    "mqtt");
  wsClient.onEvent(wsEventHandler);
  wsClient.setReconnectInterval(5000);

  mqtt.setServer(MQTT_BROKER_HOST, MQTT_BROKER_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setBufferSize(512);
  mqtt.setKeepAlive(15);
  lastMqttRetry = 0;
}

void wsEventHandler(WStype_t type, uint8_t *payload, size_t length) {
  switch (type) {
  case WStype_CONNECTED:
    wsBridge.setConnected(true);
    break;
  case WStype_DISCONNECTED:
    wsBridge.setConnected(false);
    strlcpy(noderedTgStatus, "offline", sizeof(noderedTgStatus));
    break;
  case WStype_BIN:
    wsBridge.push(payload, length);
    break;
  default:
    break;
  }
}

String buildGatewaySummaryText() {
  String ip = (WiFi.status() == WL_CONNECTED) ? WiFi.localIP().toString()
                                              : WiFi.softAPIP().toString();
  uint8_t st = lastTelemetry.state <= 4 ? lastTelemetry.state : 0;
  char buf[300];
  snprintf(buf, sizeof(buf),
           "Gateway: %s (IP: %s) | LoRa 433MHz: %s | Packets RX: %lu | "
           "Last RSSI/SNR: %d dBm / %.1f dB | Last Main State: State %u (%s)",
           deviceName, ip.c_str(), loraReady ? "ONLINE" : "NOT DETECTED",
           (unsigned long)loraPacketCount, lastLoraRssi, lastLoraSnr, st,
           STATE_LABELS[st]);
  return String(buf);
}

void publishBootNotice() {
  if (WiFi.status() != WL_CONNECTED || !mqtt.connected())
    return;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["node"] = deviceName;
  doc["board"] = NODE_BOARD_MODEL;
  doc["ip"] = WiFi.localIP().toString();
  doc["ssid"] = WiFi.SSID();
  doc["rssi"] = (int)WiFi.RSSI();
  doc["fw"] = serialized(String(FIRMWARE_VERSION, 1));
  doc["fs"] = serialized(String(currentFsVersion, 1));
  doc["lora_ready"] = loraReady;

  String out;
  serializeJson(doc, out);
  String topic = String(deviceName) + "/boot";
  mqtt.publish(topic.c_str(), out.c_str(), true);
}

void publishHealthReport() {
  if (WiFi.status() != WL_CONNECTED || !mqtt.connected())
    return;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["node"] = deviceName;
  doc["ip"] = WiFi.localIP().toString();
  doc["chip_temp"] = serialized(String(temperatureRead(), 1));
  doc["free_heap_kb"] = (uint32_t)(ESP.getFreeHeap() / 1024);
  doc["free_psram_kb"] = 0;
  doc["rssi"] = (int)WiFi.RSSI();
  doc["cpu_mhz"] = getCpuFrequencyMhz();
  doc["uptime_s"] = (uint32_t)(millis() / 1000UL);
  doc["fw"] = serialized(String(FIRMWARE_VERSION, 1));
  doc["fs"] = serialized(String(currentFsVersion, 1));
  doc["lora_ready"] = loraReady;
  doc["lora_rx_count"] = loraPacketCount;
  doc["lora_rssi"] = lastLoraRssi;

  String out;
  serializeJson(doc, out);
  String topic = String(deviceName) + "/health";
  mqtt.publish(topic.c_str(), out.c_str());
}

void publishOtaStatus(const char *status, const char *message) {
  if (WiFi.status() != WL_CONNECTED || !mqtt.connected())
    return;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["node"] = deviceName;
  doc["status"] = status;
  doc["message"] = message;

  String out;
  serializeJson(doc, out);
  String topic = String(deviceName) + "/ota/status";
  mqtt.publish(topic.c_str(), out.c_str());
}

bool publishAlertMessage(const char *type, const String &message) {
  if (WiFi.status() != WL_CONNECTED || !mqtt.connected())
    return false;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<512> doc;
#endif
  doc["node"] = deviceName;
  doc["type"] = type;
  doc["message"] = message;

  String out;
  serializeJson(doc, out);
  String topic = String(deviceName) + "/alert";
  return mqtt.publish(topic.c_str(), out.c_str());
}

void mqttCallback(char *topic, byte *payload, unsigned int length) {
  String msg;
  unsigned int cap = (length < 256) ? length : 256;
  msg.reserve(cap + 1);
  for (unsigned int i = 0; i < cap; i++) {
    msg += (char)payload[i];
  }
  msg.trim();

  if (strcmp(topic, "nodered/telegram/status") == 0) {
    strlcpy(noderedTgStatus, msg.c_str(), sizeof(noderedTgStatus));
    return;
  }

  if (strcmp(topic, "esp32/gateway_ota_trigger") == 0) {
    triggerOTA();
    return;
  }

  String cmdTopic = String(deviceName) + "/cmd";
  if (strcmp(topic, cmdTopic.c_str()) == 0) {
    String cmd = msg;
#if ARDUINOJSON_VERSION_MAJOR >= 7
    JsonDocument doc;
#else
    StaticJsonDocument<256> doc;
#endif
    if (!deserializeJson(doc, msg)) {
      const char *c = doc["cmd"] | "";
      cmd = String(c);
    }
    cmd.trim();
    cmd.toLowerCase();

    if (cmd == "health") {
      publishHealthReport();
    } else if (cmd == "ota") {
      triggerOTA();
    } else if (cmd == "reboot") {
      shouldReboot = true;
    }
  }
}

void reconnectMQTT() {
  if (WiFi.status() != WL_CONNECTED || !wsBridge.connected())
    return;

  String willTopic = String(deviceName) + "/online";
  bool connected = false;
  if (strlen(mqttUser) > 0)
    connected = mqtt.connect(deviceName, mqttUser, mqttPass, willTopic.c_str(),
                             1, true, "offline");
  else
    connected = mqtt.connect(deviceName, willTopic.c_str(), 1, true, "offline");

  if (connected) {
    // Immediately publish retained online & boot notices
    mqtt.publish(willTopic.c_str(), "online", true);
    publishBootNotice();

    // Subscribe to centralized Node-RED Fleet Telegram Hub topics
    mqtt.subscribe("nodered/telegram/status");
    mqtt.subscribe((String(deviceName) + "/cmd").c_str());
    mqtt.subscribe("esp32/gateway_ota_trigger");
  }
}

void checkAndForwardLoRaPackets() {
  if (!loraReady)
    return;

  int packetSize = LoRa.parsePacket();
  if (packetSize <= 0)
    return;

  String incoming = "";
  incoming.reserve(256);
  while (LoRa.available()) {
    char c = (char)LoRa.read();
    if (incoming.length() < 256) {
      incoming += c;
    }
  }
  incoming.trim();

  // Drop RF noise or truncated non-JSON frames cleanly before MQTT publish
  if (incoming.length() < 2 || incoming[0] != '{')
    return;

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<512> doc;
#endif
  if (deserializeJson(doc, incoming) || !doc.is<JsonObject>() ||
      doc["state"].isNull()) {
    return;
  }

  lastLoraRssi = LoRa.packetRssi();
  lastLoraSnr = LoRa.packetSnr();
  lastLoraRxMs = millis();
  loraPacketCount++;

  sanitizeDeviceName(String(doc["node"] | "lab_main_s3"), lastTelemetry.node,
                     sizeof(lastTelemetry.node), "lab_main_s3");
  lastTelemetry.state = doc["state"] | 0;
  lastTelemetry.temp = doc["temp"] | 0.0f;
  lastTelemetry.humidity = doc["humidity"] | 0.0f;
  lastTelemetry.pressure = doc["pressure"] | 0.0f;
  lastTelemetry.tvoc = doc["tvoc"] | 0;
  lastTelemetry.eco2 = doc["eco2"] | 0;
  lastTelemetry.flame = (doc["flame"] | 0) != 0;
  lastTelemetry.presence = doc["presence"] | false;
  lastTelemetry.distance_cm = doc["distance_cm"] | 0;
  lastTelemetry.uptime_s = doc["uptime_s"] | 0;

  // Enrich JSON with LoRa gateway metadata before forwarding to MQTT
  doc["node"] = lastTelemetry.node;
  doc["via"] = "lora_gateway";
  doc["lora_rssi"] = lastLoraRssi;

  String outJson;
  serializeJson(doc, outJson);

  // Forward to the Main Node's MQTT telemetry topic (Node-RED handles RBE alerts)
  String topic = String(lastTelemetry.node) + "/telemetry";
  if (WiFi.status() == WL_CONNECTED && mqtt.connected()) {
    mqtt.publish(topic.c_str(), outJson.c_str());
  }
}

// ============================================================================
//  WEB SERVER AUTHENTICATION & HTTP ROUTE HANDLERS
// ============================================================================
bool checkCredentials(const String &u, const String &p) {
  for (int i = 0; i < userCount; i++) {
    if (strcmp(users[i].username, u.c_str()) == 0 &&
        strcmp(users[i].password, p.c_str()) == 0) {
      strlcpy(activeUser, users[i].username, sizeof(activeUser));
      return true;
    }
  }
  return false;
}

void generateToken(char *buf) {
  randomSeed(micros() ^ millis());
  for (int i = 0; i < 32; i++) {
    int r = random(16);
    buf[i] = r < 10 ? '0' + r : 'a' + r - 10;
  }
  buf[32] = '\0';
}

bool isAuthenticated() {
  if (activeToken[0] == '\0')
    return false;
  String c = server.header("Cookie");
  int idx = c.indexOf("session=");
  if (idx == -1)
    return false;
  String v = c.substring(idx + 8);
  int e = v.indexOf(';');
  if (e != -1)
    v = v.substring(0, e);
  v.trim();
  return strcmp(activeToken, v.c_str()) == 0;
}

bool requireAuth() {
  if (!isAuthenticated()) {
    server.sendHeader("Location", "/login");
    server.send(302);
    return false;
  }
  return true;
}

void serveStatic(const char *path, const char *mime, bool noCache = false) {
  String gzPath = String(path) + ".gz";
  File f;
  if (LittleFS.exists(gzPath)) {
    f = LittleFS.open(gzPath, "r");
  } else if (LittleFS.exists(path)) {
    f = LittleFS.open(path, "r");
  }
  if (!f) {
    server.send(404, "text/plain", "File Not Found on LittleFS");
    return;
  }
  if (!noCache)
    server.sendHeader("Cache-Control", "public, max-age=86400");
  else
    server.sendHeader("Cache-Control", "no-cache");
  server.streamFile(f, mime);
  f.close();
}

void handleLogin() {
  if (server.method() == HTTP_GET) {
    serveStatic("/login.html", "text/html", true);
  } else {
    if (checkCredentials(server.arg("username"), server.arg("password"))) {
      generateToken(activeToken);
      server.sendHeader("Set-Cookie",
                        String("session=") + activeToken + "; Path=/");
      server.sendHeader("Location", "/");
      server.send(302);
    } else {
      server.sendHeader("Location", "/login?error=1");
      server.send(302);
    }
  }
}

void handleLogout() {
  activeToken[0] = '\0';
  server.sendHeader("Set-Cookie", "session=; Path=/; Max-Age=0");
  server.sendHeader("Location", "/login");
  server.send(302);
}

void handleStatus() {
  if (!requireAuth())
    return;
  bool staConn = (WiFi.status() == WL_CONNECTED);
  String ip =
      staConn ? WiFi.localIP().toString() : WiFi.softAPIP().toString();
  String net =
      staConn ? ("WiFi (" + WiFi.SSID() + ")") : String("AP Fallback");

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["ip"] = ip;
  doc["network"] = net;
  doc["wifiConnected"] = staConn;
  doc["ssid"] = staConn ? WiFi.SSID() : "";
  doc["apSsid"] = AP_FALLBACK_SSID;
  doc["configuredSsid"] = wifiSsid;
  doc["currentUser"] = activeUser;
  doc["state"] = lastTelemetry.state;
  doc["loraReady"] = loraReady;
  doc["loraCount"] = loraPacketCount;
  doc["loraRssi"] = lastLoraRssi;

  String out;
  serializeJson(doc, out);
  server.sendHeader("Cache-Control", "no-cache");
  server.send(200, "application/json", out);
}

void handleGetHealth() {
  if (!requireAuth())
    return;
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<256> doc;
#endif
  doc["temp"] = temperatureRead();
  doc["freeHeap"] = (uint32_t)ESP.getFreeHeap();
  doc["rssi"] = (WiFi.status() == WL_CONNECTED) ? (int)WiFi.RSSI() : 0;
  doc["cpuFreq"] = getCpuFrequencyMhz();
  doc["uptime"] = millis();
  doc["fw_ver"] = FIRMWARE_VERSION;
  doc["fs_ver"] = currentFsVersion;
  doc["otaStatus"] = lastOtaStatus;

  String out;
  serializeJson(doc, out);
  server.sendHeader("Cache-Control", "no-cache");
  server.send(200, "application/json", out);
}

void handleScanWifi() {
  if (!requireAuth())
    return;

  // Pause any in-progress STA reconnect attempt so Wi-Fi scanner is free & AP stays stable
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.disconnect(false, false);
    wifiStaConnecting = false;
    delay(60);
  }
  WiFi.scanDelete();

  // Fast 150 ms/channel active scan keeps SoftAP clients connected; retry once if busy
  int n = WiFi.scanNetworks(false, false, false, 150);
  if (n <= 0) {
    WiFi.scanDelete();
    delay(150);
    n = WiFi.scanNetworks(false, false, false, 200);
  }

  // Deduplicate SSIDs (keep strongest RSSI) and sort strongest-first
  struct ScannedNet {
    String ssid;
    int32_t rssi;
  };
  ScannedNet nets[25];
  int uniqueCount = 0;
  for (int i = 0; i < n; i++) {
    String s = WiFi.SSID(i);
    if (s.length() == 0)
      continue;
    int32_t r = WiFi.RSSI(i);
    int found = -1;
    for (int j = 0; j < uniqueCount; j++) {
      if (nets[j].ssid == s) {
        found = j;
        break;
      }
    }
    if (found >= 0) {
      if (r > nets[found].rssi)
        nets[found].rssi = r;
    } else if (uniqueCount < 25) {
      nets[uniqueCount].ssid = s;
      nets[uniqueCount].rssi = r;
      uniqueCount++;
    }
  }
  WiFi.scanDelete();

  for (int i = 0; i < uniqueCount - 1; i++) {
    for (int j = i + 1; j < uniqueCount; j++) {
      if (nets[j].rssi > nets[i].rssi) {
        ScannedNet tmp = nets[i];
        nets[i] = nets[j];
        nets[j] = tmp;
      }
    }
  }

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
  JsonArray arr = doc.to<JsonArray>();
  for (int i = 0; i < uniqueCount; i++) {
    JsonObject obj = arr.add<JsonObject>();
    obj["ssid"] = nets[i].ssid;
    obj["rssi"] = nets[i].rssi;
  }
#else
  DynamicJsonDocument doc(2048);
  JsonArray arr = doc.to<JsonArray>();
  for (int i = 0; i < uniqueCount; i++) {
    JsonObject obj = arr.createNestedObject();
    obj["ssid"] = nets[i].ssid;
    obj["rssi"] = nets[i].rssi;
  }
#endif
  String out;
  serializeJson(doc, out);
  server.sendHeader("Cache-Control", "no-cache");
  server.send(200, "application/json", out);
}

void handleSaveWifi() {
  if (!requireAuth())
    return;
  String newSsid = server.arg("ssid");
  String newPass = server.arg("pass");
  newSsid.trim();
  if (newSsid.length() == 0) {
    server.send(400, "text/plain", "SSID cannot be empty");
    return;
  }
  strlcpy(wifiSsid, newSsid.c_str(), sizeof(wifiSsid));
  if (newPass.length() > 0) {
    strlcpy(wifiPass, newPass.c_str(), sizeof(wifiPass));
  }
  saveConfig();
  server.send(200, "text/plain", "Wi-Fi credentials saved! Reconnecting...");
  delay(200);
  WiFi.disconnect(false, false);
  delay(100);
  WiFi.begin(wifiSsid, wifiPass);
  wifiStaConnecting = true;
  wifiStaConnectStart = millis();
  lastWifiRetry = millis();
}

void handleSaveAuth() {
  if (!requireAuth())
    return;
  String uname = server.arg("username");
  String curPass = server.arg("currentPass");
  String newPass = server.arg("newPass");
  uname.trim();

  if (uname.length() == 0 || newPass.length() == 0) {
    server.send(400, "text/plain", "Username and new password are required");
    return;
  }

  int targetIdx = -1;
  for (int i = 0; i < userCount; i++) {
    if (strcmp(users[i].password, curPass.c_str()) == 0) {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx == -1) {
    server.send(403, "text/plain", "Current password is incorrect");
    return;
  }

  strlcpy(users[targetIdx].username, uname.c_str(),
          sizeof(users[targetIdx].username));
  strlcpy(users[targetIdx].password, newPass.c_str(),
          sizeof(users[targetIdx].password));
  strlcpy(activeUser, uname.c_str(), sizeof(activeUser));
  saveUsers();
  server.send(200, "text/plain", "OK");
}

void handleGetConfig() {
  if (!requireAuth())
    return;
  bool mqttConn = (WiFi.status() == WL_CONNECTED) && mqtt.connected();
  bool tgConn = mqttConn && (strcmp(noderedTgStatus, "connected") == 0);

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["deviceName"] = deviceName;
  doc["brokerEndpoint"] = "wss://lab-mqtt.ikmaliman.my/mqtt";
  doc["mqttConnected"] = mqttConn;
  doc["telegramConnected"] = tgConn;
  doc["telegramStatus"] = mqttConn ? noderedTgStatus : "offline";
  doc["alertEveryVal"] = alertEveryVal;
  doc["alertEveryUnit"] = alertEveryUnit;

  String out;
  serializeJson(doc, out);
  server.sendHeader("Cache-Control", "no-cache");
  server.send(200, "application/json", out);
}

void handleSaveIotAlerts() {
  if (!requireAuth())
    return;
  String dev = server.arg("deviceName");
  String everyVal = server.arg("alertEveryVal");
  String everyUnit = server.arg("alertEveryUnit");

  char oldName[32];
  strlcpy(oldName, deviceName, sizeof(oldName));

  if (dev.length() > 0) {
    sanitizeDeviceName(dev, deviceName, sizeof(deviceName), "lab_gateway_xiao");
  }
  if (everyVal.length() > 0) {
    alertEveryVal = constrain(everyVal.toInt(), 0, 9999);
  }
  if (everyUnit == "seconds" || everyUnit == "minutes" || everyUnit == "hours") {
    strlcpy(alertEveryUnit, everyUnit.c_str(), sizeof(alertEveryUnit));
  }

  saveConfig();
  lastPeriodicAlertMs = millis();

  if (strcmp(oldName, deviceName) != 0) {
    if (mqtt.connected()) {
      mqtt.publish((String(oldName) + "/online").c_str(), "offline", true);
      mqtt.disconnect();
    }
    ArduinoOTA.setHostname(deviceName);
    lastMqttRetry = 0;
  }

  server.send(200, "text/plain", "OK");
}

void handleSendTestAlert() {
  if (!requireAuth())
    return;
  if (WiFi.status() != WL_CONNECTED || !mqtt.connected()) {
    server.send(400, "text/plain",
                "MQTT broker is disconnected. Connect Wi-Fi and check fleet credentials.");
    return;
  }
  String msg = "Test alert from " + buildGatewaySummaryText();
  if (!publishAlertMessage("test", msg)) {
    server.send(500, "text/plain", "Failed to publish test alert over MQTT.");
    return;
  }
  if (strcmp(noderedTgStatus, "connected") == 0) {
    server.send(200, "text/plain",
                "Test alert published to Node-RED — check Telegram shortly.");
  } else {
    server.send(200, "text/plain",
                "Published to MQTT, but Node-RED Telegram Bot appears disconnected.");
  }
}

void handleCheckUpdate() {
  if (!requireAuth())
    return;
  if (WiFi.status() != WL_CONNECTED) {
    server.send(400, "text/plain",
                "Wi-Fi STA is not connected. Connect to Wi-Fi first.");
    return;
  }
  triggerOTA();
  server.send(200, "text/plain",
              "Checking remote repository for Gateway updates... Watch banner "
              "or Node-RED Telegram for status.");
}

// ============================================================================
//  SETUP
// ============================================================================
void setup() {
  // 1. Mount LittleFS & Load Configurations
  if (LittleFS.begin(true)) {
    if (LittleFS.exists("/fs_version.txt")) {
      File f = LittleFS.open("/fs_version.txt", "r");
      if (f) {
        currentFsVersion = f.readString().toFloat();
        f.close();
      }
    }
  }

  loadConfig();
  loadUsers();

  // 2. Initialize LoRa SX1278 (433 MHz) using XIAO ESP32C3 Strapping-Safe SPI
  // SCK=D2(4), MISO=D3(5), MOSI=D4(6), CS=D5(7), RST=D1(3), DIO0=D10(10)
  SPI.begin(PIN_LORA_SCK, PIN_LORA_MISO, PIN_LORA_MOSI, PIN_LORA_CS);
  LoRa.setPins(PIN_LORA_CS, PIN_LORA_RST, PIN_LORA_DIO0);
  if (LoRa.begin(LORA_FREQUENCY)) {
    LoRa.setSyncWord(LORA_SYNC_WORD);
    LoRa.enableCrc();
    loraReady = true;
  }

  // 3. Start Wi-Fi (AP + STA on fixed channel 1; disable aggressive auto-reconnect
  //    so background STA channel-hopping never drops direct AP setup clients)
  WiFi.persistent(false);
  WiFi.mode(WIFI_AP_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(false);
  WiFi.softAP(AP_FALLBACK_SSID, AP_FALLBACK_PASS, 1, 0, 4);

  if (strlen(wifiSsid) > 0) {
    WiFi.begin(wifiSsid, wifiPass);
    unsigned long startWait = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startWait < 10000) {
      delay(250);
    }
    if (WiFi.status() != WL_CONNECTED) {
      WiFi.disconnect(false, false);
      lastWifiRetry = millis();
    }
  }

  // 4. Create OTA status queue & initialize Azure WSS MQTT transport
  otaStatusQueue = xQueueCreate(8, sizeof(OtaStatusMsg));
  applyMqttTransport();

  // 5. Register HTTP Server Routes (3-Tab GUI + Login)
  const char *headerKeys[] = {"Cookie"};
  server.collectHeaders(headerKeys, 1);

  server.on("/login", handleLogin);
  server.on("/logout", handleLogout);
  server.on("/style.css", HTTP_GET,
            []() { serveStatic("/style.css", "text/css"); });
  server.on("/app.js", HTTP_GET,
            []() { serveStatic("/app.js", "application/javascript"); });

  server.on("/", HTTP_GET, []() {
    if (!requireAuth())
      return;
    serveStatic("/index.html", "text/html", true);
  });
  server.on("/iot", HTTP_GET, []() {
    if (!requireAuth())
      return;
    serveStatic("/iot.html", "text/html", true);
  });
  server.on("/telegram", HTTP_GET, []() {
    if (!requireAuth())
      return;
    server.sendHeader("Location", "/iot");
    server.send(302);
  });
  server.on("/update", HTTP_GET, []() {
    if (!requireAuth())
      return;
    serveStatic("/update.html", "text/html", true);
  });

  // REST APIs
  server.on("/status", HTTP_GET, handleStatus);
  server.on("/getHealth", HTTP_GET, handleGetHealth);
  server.on("/scanWifi", HTTP_GET, handleScanWifi);
  server.on("/saveWifi", HTTP_POST, handleSaveWifi);
  server.on("/saveAuth", HTTP_POST, handleSaveAuth);
  server.on("/getConfig", HTTP_GET, handleGetConfig);
  server.on("/save", HTTP_POST, handleSaveIotAlerts);
  server.on("/telegramTest", HTTP_POST, handleSendTestAlert);
  server.on("/sendTestAlert", HTTP_POST, handleSendTestAlert);
  server.on("/checkUpdate", HTTP_POST, handleCheckUpdate);

  // Manual Firmware OTA Upload
  server.on(
      "/update/firmware", HTTP_POST,
      []() {
        if (!isAuthenticated()) {
          server.send(401, "text/plain", "Unauthorized");
          return;
        }
        server.sendHeader("Connection", "close");
        if (Update.hasError()) {
          server.send(500, "text/plain", "Firmware Update Failed");
        } else {
          server.send(200, "text/plain", "OK");
          shouldReboot = true;
        }
      },
      []() {
        if (!isAuthenticated())
          return;
        HTTPUpload &upload = server.upload();
        if (upload.status == UPLOAD_FILE_START) {
          Update.begin(UPDATE_SIZE_UNKNOWN, U_FLASH);
        } else if (upload.status == UPLOAD_FILE_WRITE) {
          Update.write(upload.buf, upload.currentSize);
        } else if (upload.status == UPLOAD_FILE_END) {
          Update.end(true);
        } else if (upload.status == UPLOAD_FILE_ABORTED) {
          Update.end();
        }
      });

  // Manual LittleFS OTA Upload (with Config Backup/Restore)
  server.on(
      "/update/filesystem", HTTP_POST,
      []() {
        if (!isAuthenticated()) {
          server.send(401, "text/plain", "Unauthorized");
          return;
        }
        server.sendHeader("Connection", "close");
        if (Update.hasError()) {
          server.send(500, "text/plain", "Filesystem Update Failed");
        } else {
          server.send(200, "text/plain", "OK");
          shouldReboot = true;
        }
      },
      []() {
        if (!isAuthenticated())
          return;
        HTTPUpload &upload = server.upload();
        if (upload.status == UPLOAD_FILE_START) {
          backupConfigs();
          Update.begin(UPDATE_SIZE_UNKNOWN, U_SPIFFS);
        } else if (upload.status == UPLOAD_FILE_WRITE) {
          Update.write(upload.buf, upload.currentSize);
        } else if (upload.status == UPLOAD_FILE_END) {
          if (Update.end(true)) {
            restoreConfigs();
          }
        } else if (upload.status == UPLOAD_FILE_ABORTED) {
          Update.end();
        }
      });

  ArduinoOTA.setHostname(deviceName);
  ArduinoOTA.onStart([]() {
    if (ArduinoOTA.getCommand() == U_SPIFFS) {
      backupConfigs();
    }
  });
  ArduinoOTA.onEnd([]() {
    if (ArduinoOTA.getCommand() == U_SPIFFS) {
      restoreConfigs();
    }
  });
  ArduinoOTA.begin();
  server.begin();
}

// ============================================================================
//  LOOP (Single-Core RISC-V Core 0: HTTP, OTA, WSS MQTT, LoRa RX & Periodic Report)
// ============================================================================
void loop() {
  if (shouldReboot) {
    delay(500);
    ESP.restart();
  }

  server.handleClient();
  ArduinoOTA.handle();

  unsigned long now = millis();

  // Manage Wi-Fi STA reconnect cleanly without disturbing active Direct AP clients
  if (WiFi.status() == WL_CONNECTED) {
    wifiStaConnecting = false;
    wsClient.loop();
    mqtt.loop();
    if (!mqtt.connected()) {
      strlcpy(noderedTgStatus, "offline", sizeof(noderedTgStatus));
      if (now - lastMqttRetry > mqttRetryInterval) {
        lastMqttRetry = now;
        reconnectMQTT();
      }
    }
  } else {
    if (mqtt.connected())
      mqtt.disconnect();
    wsBridge.setConnected(false);
    strlcpy(noderedTgStatus, "offline", sizeof(noderedTgStatus));

    if (wifiStaConnecting) {
      // Stop failed STA connect after 12s so SoftAP stays locked and stable
      if (now - wifiStaConnectStart >= 12000UL) {
        WiFi.disconnect(false, false);
        wifiStaConnecting = false;
        lastWifiRetry = now;
      }
    } else if (strlen(wifiSsid) > 0 && WiFi.softAPgetStationNum() == 0 &&
               (now - lastWifiRetry >= wifiRetryInterval)) {
      // Retry saved Wi-Fi every 30s only when no laptop/phone is using the Setup AP
      WiFi.begin(wifiSsid, wifiPass);
      wifiStaConnecting = true;
      wifiStaConnectStart = now;
      lastWifiRetry = now;
    }
  }

  // Drain thread-safe Remote OTA status notifications onto MQTT
  OtaStatusMsg otaMsg;
  while (otaStatusQueue && xQueueReceive(otaStatusQueue, &otaMsg, 0) == pdTRUE) {
    publishOtaStatus(otaMsg.status, otaMsg.message);
  }

  // Continuously check for incoming 433 MHz LoRa fallback packets from Main Node
  checkAndForwardLoRaPackets();

  // Always-on Periodic Gateway Report ("Alert Every" user-configured timer)
  uint32_t alertIntervalMs = getAlertIntervalMs();
  if (alertIntervalMs > 0 && WiFi.status() == WL_CONNECTED &&
      mqtt.connected()) {
    if (now - lastPeriodicAlertMs >= alertIntervalMs) {
      lastPeriodicAlertMs = now;
      publishAlertMessage("periodic",
                          "Periodic Gateway Report — " +
                              buildGatewaySummaryText());
    }
  }

  // Yield briefly so FreeRTOS & Wi-Fi stack share single RISC-V core smoothly
  delay(2);
}
