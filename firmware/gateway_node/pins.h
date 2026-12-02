#pragma once

// ============================================================
//  Seeed Studio XIAO ESP32C3 (Gateway Node) GPIO Pinout Config
//  Reference: docs/BluePrint.md (Section 10),
//             docs/hardware.md (Section 3) &
//             docs/firmware.md (Section 10)
// ============================================================
//  NOTE: Intentionally avoids all ESP32-C3 boot strapping pins:
//        D0 (GPIO 2), D8 (GPIO 8), and D9 (GPIO 9).
//  NOTE: The XIAO ESP32C3 has NO programmable onboard user LED,
//        so GPIO 8 (D8) is left completely untouched.
// ============================================================

// --- LoRa SX1278 433 MHz Module (Strapping-Safe Custom SPI) ---
#define PIN_LORA_SCK        4   // XIAO D2 -> SPI Clock
#define PIN_LORA_MISO       5   // XIAO D3 -> SPI Data In
#define PIN_LORA_MOSI       6   // XIAO D4 -> SPI Data Out
#define PIN_LORA_CS         7   // XIAO D5 -> Chip Select (NSS)
#define PIN_LORA_RST        3   // XIAO D1 -> Hardware Reset
#define PIN_LORA_DIO0       10  // XIAO D10 -> Packet Interrupt (DIO0)
#define LORA_FREQUENCY      433E6
#define LORA_SYNC_WORD      0xF3
