# EasyEDA Standard PCB Design & JLCPCB Ordering Guide (v3.0 — Option B Main + Plug-In Gateway)
**Project:** Smart Laboratory Safety Monitoring System (IDP)
**Ordering Strategy:** **2 Separate Boards in ONE JLCPCB Cart** *(1 single combined shipping parcel, zero multi-design panel fee!)*

| Board | PCB Dimensions | Target Grant Electronic ABS Casing | On-Board Plug-In / Double-Tape Modules |
| :--- | :--- | :--- | :--- |
| **Main Lab Node** *(Option B)* | **`82.0 × 142.0 mm`** | `95 mm (W) × 160 mm (L) × 50 mm (H)` | Edge **3-Pin `DC-005`**, flat double-tape zones for **`LM2596S` (`43×20 mm`)** & **`2-Ch 5V Relay` (`38×50 mm`)**, plug-in **dual-side 16-pin `LoRa-02`**, plug-in **3-pin `AMS1117`**, horizontal **44-pin `ESP32-S3`**, plus all sensor jumper headers |
| **Gateway Node** | **`40.0 × 68.0 mm`** | `50 mm (W) × 80 mm (L) × 25 mm (H)` | Edge-mounted **`Seeed Studio XIAO ESP32C3`** (USB-C facing casing wall), plug-in **3-pin `AMS1117`**, plug-in **dual-side 16-pin `LoRa-02`** (zero jumper wires, fits effortlessly inside `25 mm` lid!) |

---

## 1. Generated Files in `docs/pcb/`

| Folder / File | Purpose |
| :--- | :--- |
| [`main_node/IDP_Main_Node_82x142.brd`](./main_node/IDP_Main_Node_82x142.brd) | Pre-placed `82 × 142 mm` **Main Node PCB** (dedicated empty Relay & LM2596S double-tape zones, edge `DC-005`, dual-side 16P `LoRa-02`, horizontal dual-width `ESP32-S3`, pin silkscreen) |
| [`main_node/IDP_Main_Node_82x142.sch`](./main_node/IDP_Main_Node_82x142.sch) | Main Node **Schematic** matching [`firmware/main_node/pins.h`](../../firmware/main_node/pins.h) & exact `LoRa-02` pinout |
| [`gateway_node/IDP_Gateway_XIAO_40x68.brd`](./gateway_node/IDP_Gateway_XIAO_40x68.brd) | Pre-placed `40 × 68 mm` **Gateway PCB** (edge USB-C `XIAO ESP32C3` + plug-in 3P `AMS1117` + plug-in dual-side 16P `LoRa-02`) |
| [`gateway_node/IDP_Gateway_XIAO_40x68.sch`](./gateway_node/IDP_Gateway_XIAO_40x68.sch) | Gateway **Schematic** matching [`docs/hardware.md`](../hardware.md) Section 3 (`SPI.begin(4,5,6,7)`) |
| [`JLCPCB_LCSC_BOM.csv`](./JLCPCB_LCSC_BOM.csv) | Master Bill of Materials for **both** boards (all female headers, screw terminals, `DC-005`, direct-solder capacitors & `330Ω`) |

---

## 2. Step-by-Step: Opening & Routing in EasyEDA Standard

> **Remember:** In EasyEDA Standard, EAGLE files open via **`File → Open → Eagle...`** **one file at a time**. Always open **`.brd` first**, then **`.sch`**.

### A. Main Node (`IDP-Main-Node-82x142`)
1. Open `https://easyeda.com/editor` → **File → New → Project...** → name it **`IDP-Main-Node-82x142`**.
2. Click **`File → Open → Eagle...`** → select [`main_node/IDP_Main_Node_82x142.brd`](./main_node/IDP_Main_Node_82x142.brd) → **Import** → **`Ctrl + S`**.
3. Click **`File → Open → Eagle...`** → select [`main_node/IDP_Main_Node_82x142.sch`](./main_node/IDP_Main_Node_82x142.sch) → **Import** → **`Ctrl + S`**.
4. In **Design → Design Rule...**, set signal traces to **`0.30 mm`** and power nets (`+12V_RAW`, `+5V_MAIN`, `+5V_AMS_IN`, `+3V3_REG`, `GND`) to **`0.80–1.00 mm`**.
5. Run **Route → Auto Router... → Run** (keeping the **bottom-left `WIFI ANT` zone** copper-free!), pour a **BottomLayer `GND` Copper Area** (`E` → `Shift+B`), and confirm **0 DRC errors**.

### B. Gateway Node (`IDP-Gateway-XIAO-40x68`)
1. Create project **`IDP-Gateway-XIAO-40x68`**.
2. Open [`gateway_node/IDP_Gateway_XIAO_40x68.brd`](./gateway_node/IDP_Gateway_XIAO_40x68.brd) via **`File → Open → Eagle...`** → **`Ctrl + S`**, then open [`gateway_node/IDP_Gateway_XIAO_40x68.sch`](./gateway_node/IDP_Gateway_XIAO_40x68.sch) → **`Ctrl + S`**.
3. Set power nets (`+5V_XIAO_VBUS`, `+3V3_GW_LORA`, `GND`) to **`0.80 mm`** and SPI traces to **`0.30 mm`** → **Auto Router** → pour **BottomLayer `GND`** → confirm **0 DRC errors**.

### C. Combined JLCPCB Checkout (1 Shipping Parcel)
1. Click **Fabrication → One-click Order PCB/SMT** on Main Node (`82 × 142 mm`, 5 bare PCBs) → **Save to Cart**.
2. Click **Fabrication → One-click Order PCB/SMT** on Gateway Node (`40 × 68 mm`, 5 bare PCBs = **\$2.00**) → **Save to Cart**.
3. Check out both boards together from your JLCPCB cart so they ship in **one parcel**.

---

## 3. Exact Verified Dual-Side 16-Pin `LoRa-02 SX1278` Socket Orientation (`20 × 28 mm`, `25.40 mm` Row Pitch)

Solder **two `1×8P` female headers** (`U_LORA_J1` + `U_LORA_J2` on Main Node, `U_GW_LORA_J1` + `U_GW_LORA_J2` on Gateway Node) and plug your blue **`LoRa-02 SX1278`** module directly in with the **metal `Ra-02` shield facing UP** and the **U.FL antenna socket at BOTTOM-LEFT**:

| Row | Pin 1 | Pin 2 | Pin 3 | Pin 4 | Pin 5 | Pin 6 | Pin 7 | Pin 8 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Top Row (`J1`)** | `GND` | `NSS` *(Main IO10 / GW D5)* | `MOSI` *(Main IO11 / GW D4)* | `MISO` *(Main IO13 / GW D3)* | `SCK` *(Main IO12 / GW D2)* | `DIO5` *(NC)* | `DIO4` *(NC)* | `GND` |
| **Bottom Row (`J2`, `25.40 mm` below `J1`)** | `GND` | `GND` | **`3.3V`** *(AMS1117)* | `RST` *(Main IO14 / GW D1)* | `DIO0` *(Main IO15 / GW D10)* | `DIO1` *(NC)* | `DIO2` *(NC)* | `DIO3` *(NC)* |

---

## 4. Assembly, Double-Tape & Safety Checklist

* **Double-Tape Insulation Safety:** Both reserved double-tape zones (`LM2596S 43×20 mm` and `2-Ch Relay 38×50 mm`) have **zero through-hole pads underneath**. Still use **thick 1–2 mm foam double-sided tape** (e.g., 3M acrylic/EVA foam tape) so the soldered pins on the bottom of the Relay and LM2596S modules sit safely insulated above the PCB solder mask!
* **Pre-Tune `LM2596S` FIRST:** Power 12V into `J_DC_IN` → `J_12V_BUCK` → `LM2596S IN+/IN-`, adjust potentiometer to **`5.10V`** unloaded with a multimeter **before** connecting `LM2596S OUT+/OUT-` to `J_5V_MAIN_IN` and `J_5V_AMS_IN`.
* **Verify `DC-005` & `LoRa-02` Row Pitch Before Ordering:** Confirm with a ruler that your blue `LoRa-02` `J1`-to-`J2` header center spacing is **`25.4 mm` (1.0 inch)** and check your Grant Electronic 3-pin `DC-005` legs against `J_DC_IN` (`LCSC C319134`).
* **ESP32-S3 Horizontal Orientation:** Wi-Fi antenna points **LEFT** (copper keep-out edge), dual USB-C ports point **RIGHT** (`U1_L` = bottom row, `U1_R`/`U1_R_ALT` = top row; test-fit `25.40 mm` vs `22.86 mm` width before soldering).
* **Gateway 25 mm Slim Casing:** Because both `XIAO ESP32C3` and `LoRa-02` plug straight into female headers (`~12.5 mm` tall total!), the entire Gateway Node closes cleanly inside your `50 × 80 × 25 mm` casing with **zero jumper wires**—just remember to **snap on the 2.4 GHz U.FL FPC antenna before plugging in USB-C!**
