// ============================================================================
//  Smart Laboratory Safety Monitoring System — Main Node (ESP32-S3-N16R8)
//  Toolchain : Arduino IDE 2.3.11 (Espressif esp32 Core 3.x)
//  Board     : ESP32S3 Dev Module (16MB Flash QIO, OPI PSRAM, Custom Partition)
//  MQTT Hub  : wss://lab-mqtt.ikmaliman.my:443/mqtt (esp32_fleet)
//  Reference : docs/BluePrint.md, docs/hardware.md, docs/firmware.md
//              & backend/README.md (Centralized Fleet Telegram Hub)
// ============================================================================

#include "FS.h"
#include "pins.h"
#include <Adafruit_BME280.h>
#include <Adafruit_NeoPixel.h>
#include <Adafruit_SGP30.h>
#include <ArduinoJson.h>
#include <ArduinoOTA.h>
#include <HTTPClient.h>
#include <HardwareSerial.h>
#include <LittleFS.h>
#include <LoRa.h>
#include <MyLD2410.h>
#include <PubSubClient.h>
#include <SPI.h>
#include <U8g2lib.h>
#include <Update.h>
#include <WebServer.h>
#include <WebSocketsClient.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Wire.h>

#define FIRMWARE_VERSION 2.4f
float currentFsVersion = 1.6f;

// Automatic Environmental Ventilation Thresholds (Objective 2, inside STATE_NORMAL)
const float ENV_FAN_TEMP_ON_C = 35.0f;   // Turn fans ON when Temp >= 35.0 C
const float ENV_FAN_TEMP_OFF_C = 34.0f;  // Hysteresis: OFF once Temp <= 34.0 C
const float ENV_FAN_HUM_ON_PCT = 75.0f;  // Turn fans ON when Humidity >= 75.0%
const float ENV_FAN_HUM_OFF_PCT = 72.0f; // Hysteresis: OFF once Humidity <= 72.0%

// ─── Hardcoded Public Azure WSS MQTT Endpoint (Option 2 Security) ───────────
const char *MQTT_BROKER_HOST = "lab-mqtt.ikmaliman.my";
const int MQTT_BROKER_PORT = 443;
const char *MQTT_BROKER_PATH = "/mqtt";
const char *NODE_BOARD_MODEL = "ESP32-S3-N16R8";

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

// ============================================================================
//  SAFETY STATES & SHARED TELEMETRY TYPES
// ============================================================================
enum SafetyState : uint8_t {
  STATE_NORMAL = 0,    // TVOC <= 500 && Flame == 0
  STATE_WARNING = 1,   // Minor Chemical Leak: 500 < TVOC <= 1500 && Flame == 0
  STATE_CRITICAL = 2,  // Severe Toxic Leak: TVOC > 1500 && Flame == 0
  STATE_EMERGENCY = 3, // Confirmed Fire: Flame == 1 && (Temp >= 45C || TVOC >= 500 || rapid rise)
  STATE_GLITCH = 4     // Sensor Glitch: Flame == 1 && Temp < 45C && TVOC < 500
};

const char *const STATE_LABELS[5] = {
    "NORMAL", "WARNING (GAS LEAK)", "CRITICAL (TOXIC LEAK)",
    "EMERGENCY (FIRE)", "SENSOR GLITCH"};

enum PresenceType : uint8_t {
  PRESENCE_NONE = 0,       // No Target — lab is empty
  PRESENCE_MOVING = 1,     // Moving Target — walking / working
  PRESENCE_STATIONARY = 2  // Stationary Target — sitting still / fainted / breathing
};

const char *const PRESENCE_TYPE_STR[3] = {"none", "moving", "stationary"};
const char *const PRESENCE_TYPE_LABEL[3] = {"None", "Moving", "Stationary"};

struct SensorSnapshot {
  float temp;
  float humidity;
  float pressure;
  uint16_t tvoc;
  uint16_t eco2;
  bool flame;
  bool presence;
  PresenceType presenceType;
  uint16_t distance_cm;
  SafetyState state;
  bool fanOn;
  bool atomizerOn;
  bool buzzerOn;
};

struct TelemetryPacket {
  float temp;
  float humidity;
  float pressure;
  uint16_t tvoc;
  uint16_t eco2;
  bool flame;
  bool presence;
  uint8_t presenceType;
  uint16_t distance_cm;
  uint8_t state;
  bool isEdgeTrigger;
  bool isRadarOnly;
  uint32_t uptime_s;
};

struct OtaStatusMsg {
  char status[20];
  char message[180];
};

// FreeRTOS Synchronization Primitives
SemaphoreHandle_t sensorMutex = NULL;
QueueHandle_t telemetryQueue = NULL;
QueueHandle_t otaStatusQueue = NULL;
TaskHandle_t sensorTaskHandle = NULL;

SensorSnapshot latestSnapshot = {25.0f, 55.0f, 1013.2f, 0,
                                 400,   false, false,   PRESENCE_NONE,
                                 0,     STATE_NORMAL,   false,
                                 false, false};

// Flame ISR flag + microsecond timestamp for local actuation timing
volatile bool flameIsrTriggered = false;
volatile uint32_t flameIsrUs = 0;
void IRAM_ATTR onFlameISR() {
  flameIsrTriggered = true;
  flameIsrUs = (uint32_t)micros();
}

// Wireless Local Actuation Timing Ring Buffer (Viewable at http://<ESP_IP>/timing)
struct TimingSample {
  uint32_t uptime_s;
  uint32_t elapsed_us;
  uint8_t fromState;
  uint8_t toState;
  bool isFlameIsr;
  bool fanOn;
  float temp;
  float humidity;
  uint16_t tvoc;
};
const int TIMING_LOG_CAP = 100;
TimingSample timingLog[TIMING_LOG_CAP];
int timingLogCount = 0;

// ============================================================================
//  HARDWARE DRIVER INSTANCES & DETECTION FLAGS
// ============================================================================
Adafruit_BME280 bme;
Adafruit_SGP30 sgp;
U8G2_SH1106_128X64_NONAME_F_HW_I2C oled(U8G2_R0, /* reset=*/U8X8_PIN_NONE);
HardwareSerial radarSerial(1);
MyLD2410 radar(radarSerial);
Adafruit_NeoPixel strip(NEOPIXEL_COUNT, PIN_NEOPIXEL, NEO_GRB + NEO_KHZ800);

bool bmeReady = false;
bool sgpReady = false;
bool oledReady = false;
bool radarReady = false;
bool loraReady = false;

// ============================================================================
//  NETWORK, FLEET MQTT, AUTH & PERIODIC ALERT CONFIGURATION
// ============================================================================
const char *AP_FALLBACK_SSID = "LabSafety-S3-Setup";
const char *AP_FALLBACK_PASS = "12345678";

char deviceName[32] = "lab_main_s3";
char wifiSsid[64] = "";
char wifiPass[64] = "";
char mqttUser[33] = "esp32_fleet";
char mqttPass[65] = "";
uint32_t alertEveryVal = 5;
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

char noderedTgStatus[24] = "offline";
unsigned long lastPeriodicAlertMs = 0;
unsigned long lastMqttRetry = 0;
const unsigned long mqttRetryInterval = 5000;
unsigned long lastWifiRetry = 0;
const unsigned long wifiRetryInterval = 30000;
bool wifiStaConnecting = false;
unsigned long wifiStaConnectStart = 0;
bool wifiManualDisconnect = false;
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
//  HELPERS & SGP30 BASELINE PERSISTENCE
// ============================================================================
uint32_t getAlertIntervalMs() {
  if (alertEveryVal == 0)
    return 0;
  if (strcmp(alertEveryUnit, "seconds") == 0)
    return alertEveryVal * 1000UL;
  if (strcmp(alertEveryUnit, "hours") == 0)
    return alertEveryVal * 3600000UL;
  return alertEveryVal * 60000UL; // default: minutes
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

// Calculate absolute humidity [mg/m^3] with approximation formula from Sensirion SGP30 datasheet
uint32_t getAbsoluteHumidity(float temperature, float humidity) {
  const float absoluteHumidity =
      216.7f * ((humidity / 100.0f) * 6.112f *
                exp((17.62f * temperature) / (243.12f + temperature)) /
                (273.15f + temperature)); // [g/m^3]
  const uint32_t absoluteHumidityScaled =
      static_cast<uint32_t>(1000.0f * absoluteHumidity); // [mg/m^3]
  return absoluteHumidityScaled;
}

bool sgpBaselineLoaded = false;
volatile unsigned long sgpInitMs = 0;
volatile bool sgpRefreshRequested = false;

void removeSgpBaselineFile() {
  detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
  if (LittleFS.exists("/baseline.txt")) {
    LittleFS.remove("/baseline.txt");
  }
  attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
}

void loadSgpBaseline() {
  sgpBaselineLoaded = false;
  if (!sgpReady || !LittleFS.exists("/baseline.txt"))
    return;
  File f = LittleFS.open("/baseline.txt", "r");
  if (!f)
    return;
  String line = f.readStringUntil('\n');
  f.close();
  line.trim();

  // Only accept v2 baselines (12h-stabilized, mutex-free I2C).
  // Purge legacy/potentially-corrupted baselines so SGP30 never locks at 0/400.
  uint32_t eco2_base = 0, tvoc_base = 0;
  if (line.startsWith("v2:") &&
      sscanf(line.c_str() + 3, "%lx,%lx", &eco2_base, &tvoc_base) == 2 &&
      eco2_base > 0 && eco2_base < 0xFFFF && tvoc_base > 0 &&
      tvoc_base < 0xFFFF) {
    if (sgp.setIAQBaseline((uint16_t)eco2_base, (uint16_t)tvoc_base)) {
      sgpBaselineLoaded = true;
    }
  } else {
    removeSgpBaselineFile();
  }
}

void clearStaleSgpBaseline() {
  if (!sgpReady)
    return;
  removeSgpBaselineFile();
  sgp.IAQinit();
  sgpInitMs = millis();
  sgpBaselineLoaded = false;
}

bool initSgp30(bool allowLoadBaseline) {
  Wire.setClock(100000);
  for (int attempt = 0; attempt < 3; attempt++) {
    if (sgp.begin(&Wire)) {
      sgpReady = true;
      sgpInitMs = millis();
      sgpBaselineLoaded = false;
      if (allowLoadBaseline) {
        loadSgpBaseline();
      }
      return true;
    }
    delay(50);
  }
  sgpReady = false;
  return false;
}

// Called ONLY from sensorAndSafetyTask (single owner of the Wire I2C bus)
// Purges baseline, soft-resets the SGP30 chip, and restarts IAQinit()
bool refreshSgp30Now() {
  removeSgpBaselineFile();
  Wire.setClock(100000);
  sgp.softReset();
  delay(20);
  bool ok = initSgp30(false);
  if (oledReady) {
    oled.setBusClock(100000);
  }
  return ok;
}

// Called ONLY from sensorAndSafetyTask (single owner of the Wire I2C bus)
void saveSgpBaseline(SafetyState state, uint16_t tvoc) {
  // Only save baseline in clean air (State 0 Normal and TVOC < 200 ppb)
  if (!sgpReady || state != STATE_NORMAL || tvoc >= 200)
    return;
  uint16_t eco2_base = 0, tvoc_base = 0;
  if (!sgp.getIAQBaseline(&eco2_base, &tvoc_base))
    return;
  if (eco2_base == 0 || eco2_base == 0xFFFF || tvoc_base == 0 ||
      tvoc_base == 0xFFFF)
    return;

  // Briefly mute GPIO 4 hardware interrupt during flash write per docs/firmware.md
  detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
  File f = LittleFS.open("/baseline.txt", "w");
  if (f) {
    f.printf("v2:%04X,%04X\n", eco2_base, tvoc_base);
    f.close();
  }
  attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
}

// ============================================================================
//  CONFIG LOAD / SAVE (LittleFS — Option 2 Credentials Persisted in config.json)
// ============================================================================
void loadConfig() {
  strlcpy(deviceName, "lab_main_s3", sizeof(deviceName));
  wifiSsid[0] = '\0';
  wifiPass[0] = '\0';
  strlcpy(mqttUser, "esp32_fleet", sizeof(mqttUser));
  mqttPass[0] = '\0';
  alertEveryVal = 5;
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
    sanitizeDeviceName(String(doc["deviceName"] | "lab_main_s3"), deviceName,
                       sizeof(deviceName), "lab_main_s3");
    strlcpy(wifiSsid, doc["wifiSsid"] | "", sizeof(wifiSsid));
    strlcpy(wifiPass, doc["wifiPass"] | "", sizeof(wifiPass));
    const char *u = doc["mqttUser"] | "esp32_fleet";
    strlcpy(mqttUser, strlen(u) > 0 ? u : "esp32_fleet", sizeof(mqttUser));
    strlcpy(mqttPass, doc["mqttPass"] | "", sizeof(mqttPass));
    alertEveryVal = constrain((int)(doc["alertEveryVal"] | 5), 0, 9999);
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

  detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
  File f = LittleFS.open("/config.json", "w");
  if (f) {
    serializeJsonPretty(doc, f);
    f.close();
  }
  attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
}

void loadUsers() {
  strlcpy(users[0].username, "admin", sizeof(users[0].username));
  strlcpy(users[0].password, "admin123", sizeof(users[0].password));
  userCount = 1;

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
  detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
  File f = LittleFS.open("/users.json", "w");
  if (f) {
    serializeJsonPretty(doc, f);
    f.close();
  }
  attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
}

// ============================================================================
//  BACKUP / RESTORE CONFIGS ACROSS LITTLEFS OTA
// ============================================================================
String bk_config, bk_users, bk_baseline;

void backupConfigs() {
  bk_config = "";
  bk_users = "";
  bk_baseline = "";
  File f;
  if ((f = LittleFS.open("/config.json", "r"))) {
    bk_config = f.readString();
    f.close();
  }
  if ((f = LittleFS.open("/users.json", "r"))) {
    bk_users = f.readString();
    f.close();
  }
  if ((f = LittleFS.open("/baseline.txt", "r"))) {
    bk_baseline = f.readString();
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
  if (bk_baseline.length() > 0 && (f = LittleFS.open("/baseline.txt", "w"))) {
    f.print(bk_baseline);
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
    detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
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
    attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
  }
  http.end();
  return success;
}

void performGitHubOTA() {
  enqueueOtaStatus("checking", "Checking remote repository for updates...");

  WiFiClientSecure *client = new WiFiClientSecure;
  if (!client) {
    enqueueOtaStatus("failed", "OTA failed: Out of memory.");
    return;
  }
  client->setInsecure();

  HTTPClient http;
  http.begin(*client, "https://raw.githubusercontent.com/imaller43/"
                      "Smart_Laboratory_Monitoring_System-IDP/main/firmware/"
                      "version.json");
  int httpCode = http.GET();
  if (httpCode != HTTP_CODE_OK) {
    enqueueOtaStatus("failed",
                     "Update check failed: Could not fetch firmware/version.json (HTTP " +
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
                     "Update check failed: Invalid version.json format.");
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
                     "Downloading firmware v" + String(newFwVer, 1) + "...");
    if (downloadAndFlash(client, fwUrl, U_FLASH)) {
      enqueueOtaStatus("downloading",
                       "Firmware updated to v" + String(newFwVer, 1) + "!");
      rebootNeeded = true;
    } else {
      enqueueOtaStatus("failed", "Firmware update failed.");
    }
  }

  if (fsHasNewer) {
    enqueueOtaStatus("downloading",
                     "Downloading LittleFS v" + String(newFsVer, 1) + "...");
    if (downloadAndFlash(client, fsUrl, U_SPIFFS)) {
      enqueueOtaStatus("downloading",
                       "LittleFS updated to v" + String(newFsVer, 1) + "!");
      rebootNeeded = true;
    } else {
      enqueueOtaStatus("failed", "LittleFS update failed.");
    }
  }

  delete client;

  if (rebootNeeded) {
    enqueueOtaStatus("success", "Update complete! Rebooting ESP32-S3...");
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
//  CORE 1: SENSOR POLLING, DISPLAY & SAFETY STATE MACHINE TASK
// ============================================================================
void updateActuatorsAndLed(SafetyState state, bool envVentActive, bool &fanOut,
                           bool &atomOut, bool &buzzOut) {
  unsigned long now = millis();
  uint32_t ledColor = 0;

  switch (state) {
  case STATE_NORMAL:
    // Objective 2: Automatic ventilation fan control by Temp (>=35C) or Humidity (>=75%)
    fanOut = envVentActive;
    atomOut = false;
    buzzOut = false;
    ledColor = strip.Color(0, 180, 0); // Green
    break;

  case STATE_WARNING: {
    // State 1: Minor Chemical Leak -> Yellow, Fan ON, Buzzer beeps 2x / 2 sec
    fanOut = true;
    atomOut = false;
    unsigned long phase = now % 2000UL;
    buzzOut = (phase < 150) || (phase >= 300 && phase < 450);
    ledColor = strip.Color(220, 160, 0); // Yellow
    break;
  }

  case STATE_CRITICAL: {
    // State 2: Severe Toxic Leak -> Flashing Yellow, Fan ON, Buzzer 2x / 1 sec
    fanOut = true;
    atomOut = false;
    unsigned long phase = now % 1000UL;
    buzzOut = (phase < 120) || (phase >= 240 && phase < 360);
    bool flashOn = ((now / 250) % 2) == 0;
    ledColor = flashOn ? strip.Color(255, 180, 0) : strip.Color(0, 0, 0);
    break;
  }

  case STATE_EMERGENCY: {
    // State 3: Confirmed Fire -> Flashing Red, Fan OFF, Atomizer ON, Buzzer ON
    fanOut = false;
    atomOut = true;
    buzzOut = true;
    bool flashOn = ((now / 200) % 2) == 0;
    ledColor = flashOn ? strip.Color(255, 0, 0) : strip.Color(0, 0, 0);
    break;
  }

  case STATE_GLITCH:
    // State 4: Sensor Glitch -> Blue, all actuators OFF
    fanOut = false;
    atomOut = false;
    buzzOut = false;
    ledColor = strip.Color(0, 80, 255); // Blue
    break;
  }

  digitalWrite(PIN_RELAY_FAN, fanOut ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
  digitalWrite(PIN_RELAY_ATOMIZER, atomOut ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
  digitalWrite(PIN_BUZZER, buzzOut ? BUZZER_ON_LEVEL : BUZZER_OFF_LEVEL);

  for (int i = 0; i < NEOPIXEL_COUNT; i++) {
    strip.setPixelColor(i, ledColor);
  }
  strip.show();
}

void updateOledDisplay(const SensorSnapshot &snap) {
  if (!oledReady)
    return;
  oled.clearBuffer();
  oled.setFont(u8g2_font_6x10_tf);

  // Top Header Bar: State
  char line1[32];
  snprintf(line1, sizeof(line1), "ST%d: %s", (int)snap.state,
           STATE_LABELS[snap.state]);
  oled.drawStr(0, 10, line1);
  oled.drawHLine(0, 13, 128);

  // Line 2: Temp & Humidity
  char line2[32];
  snprintf(line2, sizeof(line2), "T:%.1fC  H:%.1f%%", snap.temp, snap.humidity);
  oled.drawStr(0, 26, line2);

  // Line 3: TVOC & eCO2
  char line3[32];
  snprintf(line3, sizeof(line3), "TVOC:%uppb CO2:%u", snap.tvoc, snap.eco2);
  oled.drawStr(0, 38, line3);

  // Line 4: Radar Presence Type & Distance (128px / 6px = 21 chars max)
  char line4[32];
  if (snap.presenceType == PRESENCE_MOVING) {
    snprintf(line4, sizeof(line4), "Radar:Moving %ucm", snap.distance_cm);
  } else if (snap.presenceType == PRESENCE_STATIONARY) {
    snprintf(line4, sizeof(line4), "Rad:Stationary %ucm", snap.distance_cm);
  } else {
    snprintf(line4, sizeof(line4), "Radar:None (0cm)");
  }
  oled.drawStr(0, 50, line4);

  // Line 5: Flame & Wi-Fi IP
  char line5[32];
  String ip = (WiFi.status() == WL_CONNECTED) ? WiFi.localIP().toString()
                                              : WiFi.softAPIP().toString();
  snprintf(line5, sizeof(line5), "Flm:%d IP:%s", snap.flame ? 1 : 0,
           ip.c_str());
  oled.drawStr(0, 62, line5);

  oled.sendBuffer();
}

void sensorAndSafetyTask(void *pv) {
  unsigned long lastPollMs = 0;
  unsigned long lastPublishMs = 0;
  unsigned long lastHumidityCompMs = 0;
  unsigned long lastSgpRetryMs = 0;
  unsigned long lastBaselineSaveMs = 0;
  uint8_t sgpFailCount = 0;
  float prevTemp = 25.0f;
  bool prevTempInitialized = false;
  bool baselineValidated = false;
  SafetyState currentState = STATE_NORMAL;
  PresenceType lastPublishedPresence = PRESENCE_NONE;
  bool envVentActive = false;
  bool envLatched = false;
  float latchedTemp = 25.0f;
  float latchedHumidity = 55.0f;
  float latchedPressure = 1013.2f;
  uint16_t latchedTvoc = 0;
  uint16_t latchedEco2 = 400;

  // Running sum/count for Mode A (3-minute averaging in States 0 & 4)
  double sumTemp = 0.0;
  uint32_t sumTvoc = 0;
  uint32_t sampleCount = 0;

  for (;;) {
    unsigned long now = millis();

    // 0. Handle on-demand SGP30 soft-reset request from Web GUI / MQTT cleanly on Core 1
    if (sgpRefreshRequested) {
      sgpRefreshRequested = false;
      refreshSgp30Now();
      now = millis();
      sgpFailCount = 0;
      baselineValidated = false;
      lastHumidityCompMs = 0;
      if (sensorMutex &&
          xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
        latestSnapshot.tvoc = 0;
        latestSnapshot.eco2 = 400;
        xSemaphoreGive(sensorMutex);
      }
    }

    // 1. Continuously parse HLK-LD2410C UART frames (none / moving / stationary)
    if (radarReady && radar.check() == MyLD2410::DATA) {
      bool moving = radar.movingTargetDetected();
      bool stationary = radar.stationaryTargetDetected();
      bool anyPres = radar.presenceDetected();

      PresenceType pType = PRESENCE_NONE;
      uint16_t dist = 0;

      if (moving) {
        // Priority: moving overrides stationary when both energy gates trigger during motion
        pType = PRESENCE_MOVING;
        dist = (uint16_t)radar.movingTargetDistance();
        if (dist == 0)
          dist = (uint16_t)radar.detectedDistance();
      } else if (stationary || anyPres) {
        // Sitting still, fainted, or breathing (micro-motion)
        pType = PRESENCE_STATIONARY;
        dist = (uint16_t)radar.stationaryTargetDistance();
        if (dist == 0)
          dist = (uint16_t)radar.detectedDistance();
      }

      if (sensorMutex &&
          xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(5)) == pdTRUE) {
        latestSnapshot.presence = (pType != PRESENCE_NONE);
        latestSnapshot.presenceType = pType;
        latestSnapshot.distance_cm = dist;
        xSemaphoreGive(sensorMutex);
      }
    }

    // 2. Check IR Flame Sensor immediately (ISR or direct digitalRead)
    bool flameActive = (digitalRead(PIN_FLAME) == FLAME_ACTIVE_LEVEL);

    // 3. Strictly 1Hz (1000ms) I2C Polling for BME280 & SGP30 + OLED update
    bool trigger1HzEval = (now - lastPollMs >= 1000UL);
    bool wasFlameIsr = flameIsrTriggered;
    if (trigger1HzEval || wasFlameIsr) {
      flameIsrTriggered = false;
      uint32_t isrStartUs = flameIsrUs;
      uint32_t evalStartUs = (uint32_t)micros();

      float t = latestSnapshot.temp;
      float h = latestSnapshot.humidity;
      float p = latestSnapshot.pressure;
      uint16_t tvoc = latestSnapshot.tvoc;
      uint16_t eco2 = latestSnapshot.eco2;

      if (trigger1HzEval) {
        lastPollMs = now;
        if (bmeReady) {
          float rt = bme.readTemperature();
          float rh = bme.readHumidity();
          float rp = bme.readPressure() / 100.0F;
          if (!isnan(rt))
            t = rt;
          if (!isnan(rh))
            h = rh;
          if (!isnan(rp))
            p = rp;

          // Feed BME280 Absolute Humidity Compensation to SGP30 every 30 seconds
          if (sgpReady && t > -10.0f && t < 80.0f && h >= 1.0f &&
              h <= 100.0f &&
              (lastHumidityCompMs == 0 ||
               (now - lastHumidityCompMs >= 30000UL))) {
            lastHumidityCompMs = now;
            sgp.setHumidity(getAbsoluteHumidity(t, h));
          }
        }

        // Auto-retry SGP30 initialization every 10s if missing at boot or dropped mid-run
        if (!sgpReady && (now - lastSgpRetryMs >= 10000UL)) {
          lastSgpRetryMs = now;
          if (initSgp30(false)) {
            now = millis();
            sgpFailCount = 0;
            baselineValidated = false;
            lastHumidityCompMs = 0;
          }
        }

        if (sgpReady) {
          if (sgp.IAQmeasure()) {
            sgpFailCount = 0;
            // 1) First 20 seconds after (re)init: allow SGP30 MOX heater warm-up
            if (now - sgpInitMs < 20000UL) {
              tvoc = 0;
              eco2 = 400;
            } else {
              // 2) At 20s mark: if a loaded baseline causes a false spike (>= 400 ppb),
              //    automatically purge it and re-zero SGP30 via IAQinit()
              if (!baselineValidated) {
                baselineValidated = true;
                if (sgpBaselineLoaded && sgp.TVOC >= 400) {
                  clearStaleSgpBaseline();
                  now = millis();
                  tvoc = 0;
                  eco2 = 400;
                } else {
                  tvoc = sgp.TVOC;
                  eco2 = sgp.eCO2;
                }
              } else {
                tvoc = sgp.TVOC;
                eco2 = sgp.eCO2;
              }
            }
          } else {
            // Re-initialize SGP30 automatically after 5 consecutive I2C/CRC failures
            sgpFailCount++;
            if (sgpFailCount >= 5) {
              sgpReady = false;
              sgpFailCount = 0;
              lastSgpRetryMs = now;
              if (refreshSgp30Now()) {
                now = millis();
                baselineValidated = false;
                lastHumidityCompMs = 0;
              }
            }
          }
        }

        // Save SGP30 baseline ONLY from this task (no Wire I2C bus collision)
        // and only after Sensirion's 12-hour stabilization window (then hourly)
        if (sgpReady && (now - sgpInitMs >= 43200000UL) &&
            (lastBaselineSaveMs == 0 ||
             (now - lastBaselineSaveMs >= 3600000UL))) {
          lastBaselineSaveMs = now;
          saveSgpBaseline(currentState, tvoc);
        }
        sumTemp += t;
        sumTvoc += tvoc;
        sampleCount++;
      }

      // Evaluate Sensor Fusion State Machine (States 0 through 4)
      bool rapidTempRise = prevTempInitialized && ((t - prevTemp) >= 2.5f);
      if (trigger1HzEval) {
        prevTemp = t;
        prevTempInitialized = true;
      }

      SafetyState nextState = STATE_NORMAL;
      if (flameActive) {
        // Flame detected: Confirmed Fire only if Temp >= 45C, TVOC >= 500, or rapid heat spike
        // Otherwise (Temp < 45C and TVOC < 500), classify as State 4: Sensor Glitch
        if (t >= 45.0f || tvoc >= 500 || rapidTempRise) {
          nextState = STATE_EMERGENCY; // State 3: Confirmed Fire
        } else {
          nextState = STATE_GLITCH; // State 4: Sensor Glitch / False Alarm
        }
      } else {
        // No flame detected: evaluate gas leak thresholds regardless of ambient room temp
        if (tvoc > 1500) {
          nextState = STATE_CRITICAL; // State 2: Severe Toxic Leak
        } else if (tvoc > 500) {
          nextState = STATE_WARNING; // State 1: Minor Chemical Leak
        } else {
          nextState = STATE_NORMAL; // State 0: Normal / Safe
        }
      }

      bool prevEnvVent = envVentActive;
      if (!envVentActive) {
        if (t >= ENV_FAN_TEMP_ON_C || h >= ENV_FAN_HUM_ON_PCT) {
          envVentActive = true;
        }
      } else {
        if (t <= ENV_FAN_TEMP_OFF_C && h <= ENV_FAN_HUM_OFF_PCT) {
          envVentActive = false;
        }
      }
      bool envFanChanged = (currentState == STATE_NORMAL &&
                            nextState == STATE_NORMAL &&
                            envVentActive != prevEnvVent);
      bool envFanTurnedOn = (envFanChanged && envVentActive);

      bool stateChanged = (nextState != currentState);
      SafetyState prevState = currentState;
      currentState = nextState;

      bool fanOn = false, atomOn = false, buzzOn = false;
      updateActuatorsAndLed(currentState, envVentActive, fanOn, atomOn, buzzOn);
      uint32_t actDoneUs = (uint32_t)micros();

      // Log ONLY rising hazard/glitch activations & Env Fan ON (ignore cool-down drops like ST3->ST2->ST1->ST0)
      bool isRecoveryDrop =
          (currentState == STATE_NORMAL) ||
          (prevState == STATE_EMERGENCY && currentState != STATE_EMERGENCY) ||
          (prevState == STATE_CRITICAL && currentState == STATE_WARNING);
      bool shouldLogActivation =
          (stateChanged && !isRecoveryDrop) || envFanTurnedOn;

      if (shouldLogActivation) {
        uint32_t elapsedUs =
            wasFlameIsr ? (actDoneUs - isrStartUs) : (actDoneUs - evalStartUs);
        double elapsedMs = elapsedUs / 1000.0;
        if (sensorMutex &&
            xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
          if (timingLogCount >= TIMING_LOG_CAP) {
            for (int k = 1; k < TIMING_LOG_CAP; k++)
              timingLog[k - 1] = timingLog[k];
            timingLogCount = TIMING_LOG_CAP - 1;
          }
          timingLog[timingLogCount++] = {
              (uint32_t)(now / 1000UL), elapsedUs, (uint8_t)prevState,
              (uint8_t)currentState, wasFlameIsr, fanOn, t, h, tvoc};
          xSemaphoreGive(sensorMutex);
        }
        Serial.printf("[TIMING] %s | ST%u->ST%u | Local Actuation: %.2f ms | T:%.1fC H:%.1f%% TVOC:%u Fan:%s\n",
                      wasFlameIsr ? "Flame ISR" : "I2C Eval",
                      (unsigned)prevState, (unsigned)currentState,
                      (float)elapsedMs, t, h, tvoc, fanOn ? "ON" : "OFF");
      }

      // Update shared snapshot under Mutex
      SensorSnapshot snapCopy;
      if (sensorMutex &&
          xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(10)) == pdTRUE) {
        latestSnapshot.temp = t;
        latestSnapshot.humidity = h;
        latestSnapshot.pressure = p;
        latestSnapshot.tvoc = tvoc;
        latestSnapshot.eco2 = eco2;
        latestSnapshot.flame = flameActive;
        latestSnapshot.state = currentState;
        latestSnapshot.fanOn = fanOn;
        latestSnapshot.atomizerOn = atomOn;
        latestSnapshot.buzzerOn = buzzOn;
        snapCopy = latestSnapshot;
        xSemaphoreGive(sensorMutex);
      } else {
        snapCopy = latestSnapshot;
      }

      if (trigger1HzEval) {
        updateOledDisplay(snapCopy);
      }

      // Dynamic Publishing Rules:
      // - Mode A (States 0 & 4): 3-min environmental avg (5s live while Env Fan is cooling) + instant radar/fan edge
      // - Mode B (States 1, 2 & 3): 1-sec live burst
      // - Edge-Trigger Override: immediate publish on any safety state or environmental fan change
      bool isBurstMode = (currentState == STATE_WARNING ||
                          currentState == STATE_CRITICAL ||
                          currentState == STATE_EMERGENCY);
      unsigned long pubInterval =
          isBurstMode ? 1000UL : (envVentActive ? 5000UL : 180000UL);
      bool fullPublish =
          stateChanged || envFanChanged || (now - lastPublishMs >= pubInterval);
      bool presenceTypeChanged = (snapCopy.presenceType != lastPublishedPresence);
      bool radarPublish = !fullPublish && !isBurstMode && presenceTypeChanged;

      if (fullPublish) {
        lastPublishMs = now;
        lastPublishedPresence = snapCopy.presenceType;
        TelemetryPacket pkt;
        if (!isBurstMode && !stateChanged && !envFanChanged && !envVentActive &&
            sampleCount > 0) {
          pkt.temp = (float)(sumTemp / (double)sampleCount);
          pkt.tvoc = (uint16_t)(sumTvoc / sampleCount);
          sumTemp = 0.0;
          sumTvoc = 0;
          sampleCount = 0;
        } else {
          pkt.temp = snapCopy.temp;
          pkt.tvoc = snapCopy.tvoc;
          if (envFanChanged || envVentActive) {
            sumTemp = 0.0;
            sumTvoc = 0;
            sampleCount = 0;
          }
        }
        pkt.humidity = snapCopy.humidity;
        pkt.pressure = snapCopy.pressure;
        pkt.eco2 = snapCopy.eco2;
        pkt.flame = snapCopy.flame;
        pkt.presence = snapCopy.presence;
        pkt.presenceType = (uint8_t)snapCopy.presenceType;
        pkt.distance_cm = snapCopy.distance_cm;
        pkt.state = (uint8_t)currentState;
        pkt.isEdgeTrigger = stateChanged;
        pkt.isRadarOnly = false;
        pkt.uptime_s = now / 1000UL;

        // Latch latest published environmental values for intermediate radar updates
        latchedTemp = pkt.temp;
        latchedHumidity = pkt.humidity;
        latchedPressure = pkt.pressure;
        latchedTvoc = pkt.tvoc;
        latchedEco2 = pkt.eco2;
        envLatched = true;

        if (telemetryQueue) {
          xQueueSend(telemetryQueue, &pkt, 0);
        }
      } else if (radarPublish) {
        // Trigger Style 2: instant presence_type update with latched 3-min env values
        // Does NOT reset lastPublishMs or the 3-min environmental averaging accumulators
        lastPublishedPresence = snapCopy.presenceType;
        TelemetryPacket pkt;
        pkt.temp = envLatched ? latchedTemp : snapCopy.temp;
        pkt.humidity = envLatched ? latchedHumidity : snapCopy.humidity;
        pkt.pressure = envLatched ? latchedPressure : snapCopy.pressure;
        pkt.tvoc = envLatched ? latchedTvoc : snapCopy.tvoc;
        pkt.eco2 = envLatched ? latchedEco2 : snapCopy.eco2;
        pkt.flame = snapCopy.flame;
        pkt.presence = snapCopy.presence;
        pkt.presenceType = (uint8_t)snapCopy.presenceType;
        pkt.distance_cm = snapCopy.distance_cm;
        pkt.state = (uint8_t)currentState;
        pkt.isEdgeTrigger = false;
        pkt.isRadarOnly = true;
        pkt.uptime_s = now / 1000UL;

        if (telemetryQueue) {
          xQueueSend(telemetryQueue, &pkt, 0);
        }
      }
    } else {
      // Refresh blinking LEDs & buzzer cadence every 50ms between 1Hz polls
      bool fanOn = false, atomOn = false, buzzOn = false;
      updateActuatorsAndLed(currentState, envVentActive, fanOn, atomOn, buzzOn);
    }

    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

// ============================================================================
//  FLEET MQTT (WSS) & LORA FALLBACK PUBLISHING (Core 0)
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

String buildSensorSummaryText() {
  SensorSnapshot snap;
  if (sensorMutex && xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    snap = latestSnapshot;
    xSemaphoreGive(sensorMutex);
  } else {
    snap = latestSnapshot;
  }

  String ip = (WiFi.status() == WL_CONNECTED) ? WiFi.localIP().toString()
                                              : WiFi.softAPIP().toString();
  uint8_t pIdx = (snap.presenceType <= PRESENCE_STATIONARY)
                     ? (uint8_t)snap.presenceType
                     : 0;
  char buf[340];
  snprintf(buf, sizeof(buf),
           "Node: %s (IP: %s) | State %d (%s) | Temp: %.1fC | Hum: %.1f%% | "
           "Press: %.1fhPa | TVOC: %uppb | eCO2: %uppm | Flame: %s | Radar: %s "
           "(%ucm) | Fan: %s | Sprinkler: %s | Buzzer: %s",
           deviceName, ip.c_str(), (int)snap.state, STATE_LABELS[snap.state],
           snap.temp, snap.humidity, snap.pressure, snap.tvoc, snap.eco2,
           snap.flame ? "YES" : "Clear", PRESENCE_TYPE_LABEL[pIdx],
           snap.distance_cm, snap.fanOn ? "ON" : "OFF",
           snap.atomizerOn ? "ON" : "OFF", snap.buzzerOn ? "ON" : "OFF");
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
  doc["free_psram_kb"] = (uint32_t)(ESP.getFreePsram() / 1024);
  doc["rssi"] = (int)WiFi.RSSI();
  doc["cpu_mhz"] = getCpuFrequencyMhz();
  doc["uptime_s"] = (uint32_t)(millis() / 1000UL);
  doc["fw"] = serialized(String(FIRMWARE_VERSION, 1));
  doc["fs"] = serialized(String(currentFsVersion, 1));
  doc["lora_ready"] = loraReady;
  doc["lora_rx_count"] = 0;
  doc["lora_rssi"] = 0;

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

  if (strcmp(topic, "esp32/ota_trigger") == 0) {
    if (latestSnapshot.state == STATE_NORMAL) {
      triggerOTA();
    } else {
      lastOtaStatus =
          "OTA blocked by safety interlock: lab is not in State 0 (Normal).";
      publishOtaStatus("blocked", lastOtaStatus.c_str());
    }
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
      if (latestSnapshot.state == STATE_NORMAL) {
        triggerOTA();
      } else {
        lastOtaStatus =
            "OTA blocked by safety interlock: lab is not in State 0 (Normal).";
        publishOtaStatus("blocked", lastOtaStatus.c_str());
      }
    } else if (cmd == "reboot") {
      if (latestSnapshot.state == STATE_NORMAL) {
        shouldReboot = true;
      } else {
        publishAlertMessage(
            "blocked",
            "Remote reboot blocked by safety interlock: lab is not in State 0 (Normal).");
      }
    } else if (cmd == "refresh_sgp30") {
      sgpRefreshRequested = true;
      publishAlertMessage("info",
                          "SGP30 soft-reset triggered (~20s warm-up).");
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
    mqtt.subscribe("esp32/ota_trigger");
  }
}

void publishTelemetryPacket(const TelemetryPacket &pkt) {
#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["node"] = deviceName;
  doc["state"] = pkt.state;
  doc["temp"] = serialized(String(pkt.temp, 1));
  doc["humidity"] = serialized(String(pkt.humidity, 1));
  doc["pressure"] = serialized(String(pkt.pressure, 1));
  doc["tvoc"] = pkt.tvoc;
  doc["eco2"] = pkt.eco2;
  doc["flame"] = pkt.flame ? 1 : 0;
  uint8_t pIdx = (pkt.presenceType <= PRESENCE_STATIONARY)
                     ? pkt.presenceType
                     : 0;
  doc["presence"] = pkt.presence;
  doc["presence_type"] = PRESENCE_TYPE_STR[pIdx];
  doc["distance_cm"] = pkt.distance_cm;
  doc["uptime_s"] = pkt.uptime_s;

  String jsonPayload;
  serializeJson(doc, jsonPayload);

  String topic = String(deviceName) + "/telemetry";
  bool sentMqtt = false;

  if (WiFi.status() == WL_CONNECTED && mqtt.connected()) {
    sentMqtt = mqtt.publish(topic.c_str(), jsonPayload.c_str());
  }

  // Fallback to 433 MHz LoRa SX1278 if Wi-Fi/MQTT is down OR during Emergency
  // Skip LoRa for radar-only Normal updates so offline RF airtime is conserved
  if (loraReady && !pkt.isRadarOnly && (!sentMqtt || pkt.state != STATE_NORMAL)) {
    if (LoRa.beginPacket()) {
      LoRa.print(jsonPayload);
      LoRa.endPacket(true); // async non-blocking TX
    }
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
  doc["state"] = (uint8_t)latestSnapshot.state;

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

void handleTimingPage() {
  if (server.hasArg("reset") && server.arg("reset") == "1") {
    if (sensorMutex &&
        xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      timingLogCount = 0;
      xSemaphoreGive(sensorMutex);
    }
    server.sendHeader("Location", "/timing");
    server.send(302, "text/plain", "Cleared");
    return;
  }

  if (server.hasArg("del")) {
    int delIdx = server.arg("del").toInt();
    if (sensorMutex &&
        xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      if (delIdx >= 0 && delIdx < timingLogCount) {
        for (int k = delIdx + 1; k < timingLogCount; k++) {
          timingLog[k - 1] = timingLog[k];
        }
        timingLogCount--;
      }
      xSemaphoreGive(sensorMutex);
    }
    server.sendHeader("Location", "/timing");
    server.send(302, "text/plain", "Deleted");
    return;
  }

  SensorSnapshot snap;
  TimingSample copyBuf[TIMING_LOG_CAP];
  int cnt = 0;

  if (sensorMutex && xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    snap = latestSnapshot;
    cnt = timingLogCount;
    for (int i = 0; i < cnt; i++) {
      copyBuf[i] = timingLog[i];
    }
    xSemaphoreGive(sensorMutex);
  } else {
    snap = latestSnapshot;
  }

  uint32_t nIsr = 0, nI2c = 0;
  double sumIsr = 0.0, maxIsr = 0.0, sumI2c = 0.0, maxI2c = 0.0;
  uint32_t hits[5] = {0, 0, 0, 0, 0};
  for (int i = 0; i < cnt; i++) {
    double ms = copyBuf[i].elapsed_us / 1000.0;
    if (copyBuf[i].isFlameIsr) {
      nIsr++;
      sumIsr += ms;
      if (ms > maxIsr)
        maxIsr = ms;
    } else {
      nI2c++;
      sumI2c += ms;
      if (ms > maxI2c)
        maxI2c = ms;
    }
    if (copyBuf[i].fromState == 0 && copyBuf[i].toState == 0) {
      hits[0]++;
    } else if (copyBuf[i].toState >= 1 && copyBuf[i].toState <= 4) {
      hits[copyBuf[i].toState]++;
    }
  }

  String html;
  html.reserve(6500);
  html += "<!DOCTYPE html><html><head><meta charset='utf-8'>";
  html += "<meta name='viewport' content='width=device-width,initial-scale=1'>";
  html += "<meta http-equiv='refresh' content='3'>";
  html += "<title>ESP32 Local Timing Log</title>";
  html += "<style>body{font-family:Arial,sans-serif;max-width:940px;margin:16px auto;padding:0 12px;color:#111}";
  html += "table{border-collapse:collapse;width:100%;margin-top:12px;font-size:13.5px}";
  html += "th,td{border:1px solid #999;padding:5px 7px;text-align:center}th{background:#eee}";
  html += ".box{background:#f5f5f5;border:1px solid #ccc;padding:10px;margin:10px 0;line-height:1.65}";
  html += "a.btn{display:inline-block;padding:6px 12px;background:#222;color:#fff;text-decoration:none;border-radius:4px;margin-right:8px}";
  html += "a.del{display:inline-block;padding:2px 7px;background:#b00;color:#fff;text-decoration:none;border-radius:3px;font-weight:bold}</style></head><body>";
  html += "<h2>Local Actuation Timing Benchmark (FW v" + String(FIRMWARE_VERSION, 1) + " - Activations Only, Cap=100)</h2>";
  html += "<div class='box'><b>Live Status:</b> ST" + String((int)snap.state) + " (" + String(STATE_LABELS[snap.state]) + ")";
  html += " | T: " + String(snap.temp, 1) + " C | H: " + String(snap.humidity, 1) + "% | TVOC: " + String(snap.tvoc) + " ppb";
  html += " | Flame: " + String(snap.flame ? "1" : "0") + " | Fan: <b>" + String(snap.fanOn ? "ON" : "OFF") + "</b>";
  html += "<br><b>Env Fan Rule (ST0):</b> ON at T &gt;= " + String(ENV_FAN_TEMP_ON_C, 1) + " C or H &gt;= " + String(ENV_FAN_HUM_ON_PCT, 0) + "% (OFF below " + String(ENV_FAN_TEMP_OFF_C, 1) + " C &amp; " + String(ENV_FAN_HUM_OFF_PCT, 0) + "%)</div>";
  html += "<div class='box'><b>Flame ISR Delay (n=" + String(nIsr) + "):</b> Mean = ";
  html += (nIsr > 0 ? String(sumIsr / nIsr, 2) : "-") + " ms | Max = " + (nIsr > 0 ? String(maxIsr, 2) : "-") + " ms<br>";
  html += "<b>I2C Eval Delay (n=" + String(nI2c) + "):</b> Mean = ";
  html += (nI2c > 0 ? String(sumI2c / nI2c, 2) : "-") + " ms | Max = " + (nI2c > 0 ? String(maxI2c, 2) : "-") + " ms<br>";
  html += "<b>Recorded Activations:</b> ST1(Warn)=" + String(hits[1]) + " | ST2(Crit)=" + String(hits[2]) + " | ST3(Fire)=" + String(hits[3]) + " | ST4(Glitch)=" + String(hits[4]) + " | ST0-EnvFanON=" + String(hits[0]) + " <i>(recovery drops ignored)</i></div>";
  html += "<a class='btn' href='/timing'>Refresh Now</a><a class='btn' href='/timing?reset=1'>Clear All</a>";
  html += "<table><tr><th>#</th><th>Uptime (s)</th><th>Source</th><th>Activation</th><th>Local Delay (ms)</th><th>Temp (C)</th><th>Hum (%)</th><th>TVOC (ppb)</th><th>Fan</th><th>Del</th></tr>";
  for (int i = cnt - 1; i >= 0; i--) {
    String trans = (copyBuf[i].fromState == 0 && copyBuf[i].toState == 0)
                       ? "ST0 (Env Fan ON)"
                       : ("ST" + String(copyBuf[i].fromState) + " -&gt; ST" + String(copyBuf[i].toState));
    html += "<tr><td>" + String(i + 1) + "</td><td>" + String(copyBuf[i].uptime_s) + "</td><td>";
    html += (copyBuf[i].isFlameIsr ? "Flame ISR" : "I2C Eval");
    html += "</td><td>" + trans + "</td><td><b>";
    html += String(copyBuf[i].elapsed_us / 1000.0, 2) + "</b></td><td>" + String(copyBuf[i].temp, 1);
    html += "</td><td>" + String(copyBuf[i].humidity, 1) + "</td><td>" + String(copyBuf[i].tvoc);
    html += "</td><td>" + String(copyBuf[i].fanOn ? "ON" : "OFF") + "</td><td>";
    html += "<a class='del' href='/timing?del=" + String(i) + "'>X</a></td></tr>";
  }
  if (cnt == 0) {
    html += "<tr><td colspan='10'>No activations recorded yet. Trigger a hazard, glitch, or Temp &gt;= 35 C to log.</td></tr>";
  }
  html += "</table></body></html>";

  server.sendHeader("Cache-Control", "no-cache");
  server.send(200, "text/html", html);
}

void handleGetSensors() {
  if (!requireAuth())
    return;
  SensorSnapshot snap;
  if (sensorMutex && xSemaphoreTake(sensorMutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    snap = latestSnapshot;
    xSemaphoreGive(sensorMutex);
  } else {
    snap = latestSnapshot;
  }

#if ARDUINOJSON_VERSION_MAJOR >= 7
  JsonDocument doc;
#else
  StaticJsonDocument<384> doc;
#endif
  doc["temp"] = serialized(String(snap.temp, 1));
  doc["humidity"] = serialized(String(snap.humidity, 1));
  doc["pressure"] = serialized(String(snap.pressure, 1));
  doc["tvoc"] = snap.tvoc;
  doc["eco2"] = snap.eco2;
  doc["flame"] = snap.flame;
  uint8_t pIdx = (snap.presenceType <= PRESENCE_STATIONARY)
                     ? (uint8_t)snap.presenceType
                     : 0;
  doc["presence"] = snap.presence;
  doc["presence_type"] = PRESENCE_TYPE_STR[pIdx];
  doc["distance_cm"] = snap.distance_cm;
  doc["state"] = (uint8_t)snap.state;
  doc["fanOn"] = snap.fanOn;
  doc["atomizerOn"] = snap.atomizerOn;
  doc["buzzerOn"] = snap.buzzerOn;
  doc["bmeReady"] = bmeReady;
  doc["sgpReady"] = sgpReady;
  doc["sgpWarming"] = sgpReady && ((millis() - sgpInitMs) < 20000UL);
  doc["radarReady"] = radarReady;

  String out;
  serializeJson(doc, out);
  server.sendHeader("Cache-Control", "no-cache");
  server.send(200, "application/json", out);
}

void handleRefreshSgp30() {
  if (!requireAuth())
    return;
  sgpRefreshRequested = true;
  server.send(200, "text/plain",
              "SGP30 soft-reset triggered (~20s warm-up)...");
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
  wifiManualDisconnect = false;
  server.send(200, "text/plain", "Wi-Fi credentials saved! Reconnecting...");
  delay(200);
  WiFi.disconnect(false, false);
  delay(100);
  WiFi.begin(wifiSsid, wifiPass);
  wifiStaConnecting = true;
  wifiStaConnectStart = millis();
  lastWifiRetry = millis();
}

void handleDisconnectWifi() {
  if (!requireAuth())
    return;
  wifiManualDisconnect = true;
  wifiStaConnecting = false;
  server.send(200, "text/plain",
              "Wi-Fi disconnected! AP mode active on 192.168.4.1 (saved "
              "credentials kept).");
  delay(250);
  wsBridge.setConnected(false);
  strlcpy(noderedTgStatus, "offline", sizeof(noderedTgStatus));
  WiFi.disconnect(false, false);
  wsClient.disconnect();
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
    sanitizeDeviceName(dev, deviceName, sizeof(deviceName), "lab_main_s3");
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
  String msg = "Test alert from " + buildSensorSummaryText();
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
  // Safety OTA Interlock per docs/firmware.md
  if (latestSnapshot.state != STATE_NORMAL) {
    lastOtaStatus =
        "Safety Interlock Active: OTA updates are blocked while the laboratory is not in State 0 (Normal)!";
    publishOtaStatus("blocked", lastOtaStatus.c_str());
    server.send(403, "text/plain", lastOtaStatus);
    return;
  }
  if (WiFi.status() != WL_CONNECTED) {
    server.send(400, "text/plain",
                "Wi-Fi STA is not connected. Connect to Wi-Fi first.");
    return;
  }
  triggerOTA();
  server.send(200, "text/plain",
              "Checking remote repository for updates... Watch banner or "
              "Node-RED Telegram for status.");
}

// ============================================================================
//  SETUP
// ============================================================================
void setup() {
  // 1. Initialize Actuator & Input Pins to Safe Defaults immediately
  pinMode(PIN_FLAME, INPUT_PULLUP);
  pinMode(PIN_RELAY_FAN, OUTPUT);
  pinMode(PIN_RELAY_ATOMIZER, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_RELAY_FAN, RELAY_OFF_LEVEL);
  digitalWrite(PIN_RELAY_ATOMIZER, RELAY_OFF_LEVEL);
  digitalWrite(PIN_BUZZER, BUZZER_OFF_LEVEL);

  strip.begin();
  strip.setBrightness(60);
  for (int i = 0; i < NEOPIXEL_COUNT; i++)
    strip.setPixelColor(i, strip.Color(0, 180, 0));
  strip.show();

  attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);

  // 2. Mount LittleFS & Load Configurations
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

  // 3. Initialize I2C Bus (GPIO 8 SDA, GPIO 9 SCL) @ 100 kHz for breadboard stability
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  Wire.setClock(100000);
  delay(50); // Allow sensor & OLED onboard regulators to settle after power-on

  // Probe 1.3" SH1106 OLED (0x3C) — keep bus clock at 100 kHz (prevents U8g2 400 kHz jump)
  Wire.beginTransmission(0x3C);
  if (Wire.endTransmission() == 0) {
    oled.setBusClock(100000);
    oled.begin();
    oledReady = true;
    oled.clearBuffer();
    oled.setFont(u8g2_font_6x10_tf);
    oled.drawStr(0, 14, "Smart Lab Safety S3");
    oled.drawStr(0, 30, "Booting Hardware...");
    oled.sendBuffer();
  }

  // Probe BME280 (auto-check 0x76 then 0x77)
  if (bme.begin(0x76, &Wire) || bme.begin(0x77, &Wire)) {
    bmeReady = true;
  }

  // Probe SGP30 (0x58) with 3x retry & automatic purge of legacy baselines
  initSgp30(true);

  // 4. Probe HLK-LD2410C Radar on UART1 (RX=18, TX=17 @ 256000 baud)
  radarSerial.begin(RADAR_BAUD, SERIAL_8N1, PIN_RADAR_RX, PIN_RADAR_TX);
  radar.begin();
  radarReady = true;

  // 5. Probe LoRa SX1278 433 MHz on SPI (SCK=12, MISO=13, MOSI=11, CS=10)
  SPI.begin(PIN_LORA_SCK, PIN_LORA_MISO, PIN_LORA_MOSI, PIN_LORA_CS);
  LoRa.setPins(PIN_LORA_CS, PIN_LORA_RST, PIN_LORA_DIO0);
  if (LoRa.begin(LORA_FREQUENCY)) {
    LoRa.setSyncWord(LORA_SYNC_WORD);
    LoRa.enableCrc();
    loraReady = true;
  }

  // 6. Start Wi-Fi (AP + STA on fixed channel 1; disable aggressive auto-reconnect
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

  // 7. Create FreeRTOS Queues, Mutex, and Core 1 Safety Task
  sensorMutex = xSemaphoreCreateMutex();
  telemetryQueue = xQueueCreate(10, sizeof(TelemetryPacket));
  otaStatusQueue = xQueueCreate(8, sizeof(OtaStatusMsg));

  xTaskCreatePinnedToCore(sensorAndSafetyTask, "SafetyCore1", 8192, NULL, 3,
                          &sensorTaskHandle, 1);

  applyMqttTransport();

  // 8. Register HTTP Server Routes (3-Tab GUI + Login)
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
  server.on("/getSensors", HTTP_GET, handleGetSensors);
  server.on("/timing", HTTP_GET, handleTimingPage);
  server.on("/refreshSgp30", HTTP_POST, handleRefreshSgp30);
  server.on("/scanWifi", HTTP_GET, handleScanWifi);
  server.on("/saveWifi", HTTP_POST, handleSaveWifi);
  server.on("/disconnectWifi", HTTP_POST, handleDisconnectWifi);
  server.on("/saveAuth", HTTP_POST, handleSaveAuth);
  server.on("/getConfig", HTTP_GET, handleGetConfig);
  server.on("/save", HTTP_POST, handleSaveIotAlerts);
  server.on("/telegramTest", HTTP_POST, handleSendTestAlert);
  server.on("/sendTestAlert", HTTP_POST, handleSendTestAlert);
  server.on("/checkUpdate", HTTP_POST, handleCheckUpdate);

  // Manual Firmware OTA Upload (with Safety Interlock)
  server.on(
      "/update/firmware", HTTP_POST,
      []() {
        if (!isAuthenticated()) {
          server.send(401, "text/plain", "Unauthorized");
          return;
        }
        if (latestSnapshot.state != STATE_NORMAL) {
          server.send(403, "text/plain",
                      "Safety Interlock: Cannot flash during hazard state!");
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
        if (!isAuthenticated() || latestSnapshot.state != STATE_NORMAL)
          return;
        HTTPUpload &upload = server.upload();
        if (upload.status == UPLOAD_FILE_START) {
          detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
          Update.begin(UPDATE_SIZE_UNKNOWN, U_FLASH);
        } else if (upload.status == UPLOAD_FILE_WRITE) {
          Update.write(upload.buf, upload.currentSize);
        } else if (upload.status == UPLOAD_FILE_END) {
          Update.end(true);
          attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
        } else if (upload.status == UPLOAD_FILE_ABORTED) {
          Update.end();
          attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
        }
      });

  // Manual LittleFS OTA Upload (with Safety Interlock + Config Backup/Restore)
  server.on(
      "/update/filesystem", HTTP_POST,
      []() {
        if (!isAuthenticated()) {
          server.send(401, "text/plain", "Unauthorized");
          return;
        }
        if (latestSnapshot.state != STATE_NORMAL) {
          server.send(403, "text/plain",
                      "Safety Interlock: Cannot flash during hazard state!");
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
        if (!isAuthenticated() || latestSnapshot.state != STATE_NORMAL)
          return;
        HTTPUpload &upload = server.upload();
        if (upload.status == UPLOAD_FILE_START) {
          detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
          backupConfigs();
          Update.begin(UPDATE_SIZE_UNKNOWN, U_SPIFFS);
        } else if (upload.status == UPLOAD_FILE_WRITE) {
          Update.write(upload.buf, upload.currentSize);
        } else if (upload.status == UPLOAD_FILE_END) {
          if (Update.end(true)) {
            restoreConfigs();
          }
          attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
        } else if (upload.status == UPLOAD_FILE_ABORTED) {
          Update.end();
          attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
        }
      });

  // Configure Arduino IDE Wireless OTA (ArduinoOTA)
  ArduinoOTA.setHostname(deviceName);
  ArduinoOTA.onStart([]() {
    detachInterrupt(digitalPinToInterrupt(PIN_FLAME));
    if (ArduinoOTA.getCommand() == U_SPIFFS) {
      backupConfigs();
    }
    if (oledReady) {
      oled.clearBuffer();
      oled.setFont(u8g2_font_6x10_tf);
      oled.drawStr(0, 16, "Arduino IDE OTA");
      oled.drawStr(0, 32,
                   ArduinoOTA.getCommand() == U_FLASH ? "Updating Firmware..."
                                                      : "Updating LittleFS...");
      oled.sendBuffer();
    }
  });
  ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
    unsigned int pct = (total > 0) ? (progress * 100U / total) : 0;
    if (oledReady) {
      char buf[32];
      snprintf(buf, sizeof(buf), "Progress: %u%%", pct);
      oled.clearBuffer();
      oled.setFont(u8g2_font_6x10_tf);
      oled.drawStr(0, 16, "Arduino IDE OTA");
      oled.drawStr(0, 32, buf);
      oled.drawFrame(0, 42, 128, 12);
      oled.drawBox(2, 44, (pct * 124U) / 100U, 8);
      oled.sendBuffer();
    }
  });
  ArduinoOTA.onEnd([]() {
    if (ArduinoOTA.getCommand() == U_SPIFFS) {
      restoreConfigs();
    }
    if (oledReady) {
      oled.clearBuffer();
      oled.setFont(u8g2_font_6x10_tf);
      oled.drawStr(0, 24, "OTA Complete!");
      oled.drawStr(0, 42, "Rebooting...");
      oled.sendBuffer();
    }
  });
  ArduinoOTA.onError([](ota_error_t error) {
    attachInterrupt(digitalPinToInterrupt(PIN_FLAME), onFlameISR, CHANGE);
  });
  ArduinoOTA.begin();
  server.begin();
}

// ============================================================================
//  LOOP (Core 0: HTTP Web Server, WSS MQTT, Telemetry, OTA Status & Periodic Alerts)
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
    } else if (!wifiManualDisconnect && strlen(wifiSsid) > 0 &&
               WiFi.softAPgetStationNum() == 0 &&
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

  // Dequeue and publish telemetry packets from Core 1
  TelemetryPacket pkt;
  while (telemetryQueue && xQueueReceive(telemetryQueue, &pkt, 0) == pdTRUE) {
    publishTelemetryPacket(pkt);
  }

  // Always-on Periodic Alert Report ("Alert Every" user-configured timer)
  uint32_t alertIntervalMs = getAlertIntervalMs();
  if (alertIntervalMs > 0 && WiFi.status() == WL_CONNECTED &&
      mqtt.connected()) {
    if (now - lastPeriodicAlertMs >= alertIntervalMs) {
      lastPeriodicAlertMs = now;
      publishAlertMessage("periodic",
                          "Periodic Lab Report — " + buildSensorSummaryText());
    }
  }
}
