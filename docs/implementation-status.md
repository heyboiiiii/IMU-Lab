# IMU Lab implementation status

This page maps the project requirements in the [project wiki](../IMU-Lab-Wiki.md)
to the implementation currently present in this repository. It is an inventory,
not a claim that the hardware has been validated.

## Index

- [Status key and scope](#status-key-and-scope)
- [Implemented or present in code](#implemented-or-present-in-code)
- [Partially implemented](#partially-implemented)
- [Not implemented or not verified](#not-implemented-or-not-verified)
- [MVP checklist](#mvp-checklist)
- [Evidence and verification notes](#evidence-and-verification-notes)

## Status key and scope

- **Implemented** — there is a concrete implementation for the described
  capability. This does not imply physical-device validation.
- **Partial** — some of the capability exists, but an important requirement or
  working end-to-end path is missing.
- **Not implemented** — the requested capability is not implemented.

Statuses are based on source inspection and the verification recorded below.
Build and automated tests do not establish physical-device behavior.

## Implemented or present in code

| Wiki area | Status | What is present |
|---|---|---|
| MPU6050 I2C driver | **Implemented** | Configures I2C pins, address and bus speed; reads and checks `WHO_AM_I`; wakes and configures the sensor; performs a 14-byte burst read and decodes signed acceleration, temperature and gyro values. See [mpu6050.cpp](../firmware/main/sensor/mpu6050.cpp) and [mpu6050_registers.cpp](../firmware/main/sensor/mpu6050_registers.cpp). |
| Measurement units and ranges | **Implemented** | Conversion helpers support all listed accelerometer and gyro ranges and convert temperature to °C. See [processing_math.cpp](../firmware/main/processing/processing_math.cpp). |
| Periodic firmware sampling | **Implemented** | A FreeRTOS sensor task samples independently of browser connections, uses the ESP monotonic timer, calculates elapsed `dt`, and increments sequence and I2C/deadline counters. See [sensor_task.cpp](../firmware/main/sensor/sensor_task.cpp). |
| Basic six-axis orientation estimate | **Implemented** | A complementary-style filter combines gyro integration and gravity-based tilt correction, outputs a normalized quaternion, and can reset its reference. See [orientation_filter.cpp](../firmware/main/processing/orientation_filter.cpp). |
| Gyroscope calibration core | **Implemented** | Collects a target sample count, calculates per-axis means and standard deviations, accepts or rejects a result, and keeps calibration data in versioned structure form. See [calibration.cpp](../firmware/main/processing/calibration.cpp). |
| Calibration persistence | **Implemented** | Gyro calibration data is saved to and loaded from NVS; a reset operation is provided. See [calibration_store.cpp](../firmware/main/storage/calibration_store.cpp). |
| Wi-Fi access point startup | **Implemented** | Starts an ESP32 WPA2 access point with a maximum of four clients. See [wifi_manager.cpp](../firmware/main/network/wifi_manager.cpp). |
| Initial HTTP status and health routes | **Implemented** | `/api/health`, `/api/status`, and `GET /api/config` return JSON. See [http_server.cpp](../firmware/main/network/http_server.cpp). |
| Versioned telemetry and WebSocket commands | **Implemented** | `/ws` publishes protocol-version-1 JSON with units, sequence, monotonic timestamp, quaternion, Euler angles, and quality counters. It handles orientation reset and gyro-calibration commands with acknowledgements. See [websocket.cpp](../firmware/main/network/websocket.cpp). |
| Firmware math and calibration test cases | **Implemented** | Unity test cases cover signed register decoding, unit conversion, temperature conversion, quaternion validity/normalization, and gyro-calibration acceptance/rejection. See [test_processing.cpp](../firmware/main/test/test_processing.cpp). |
| SPIFFS partition and mount routine | **Implemented** | A `storage` SPIFFS partition is declared and firmware attempts to mount it. See [partitions.csv](../firmware/partitions.csv) and [filesystem.cpp](../firmware/main/storage/filesystem.cpp). |
| React dashboard | **Implemented** | Strict TypeScript/Vite app with live monitoring, quaternion-driven 3D view, labeled sensor/world axes, charts, diagnostics, calibration, basic tests, bounded recordings, replay, and CSV/JSON export. See [web/](../web/) and [web-app.md](./web-app.md). |
| Frontend connection and protocol handling | **Implemented** | Runtime telemetry validation, bounded reconnect behavior, freshness and stream-gap tracking, and a single external-store device client. See [device-client.ts](../web/src/services/device-client.ts) and [protocol.ts](../web/src/lib/protocol.ts). |
| Frontend packaging and ESP32 static hosting | **Implemented** | `tools/build-device.sh` builds the frontend and firmware; the HTTP server serves local SPIFFS assets with gzip negotiation and SPA fallback. The generated `storage.bin` is the configured `0x220000`-byte image; successful generation confirms the assets fit the configured filesystem image. |

## Partially implemented

| Wiki area | Status | Remaining work |
|---|---|---|
| Sampling diagnostics | **Partial** | Firmware missed-deadline and I2C counters plus WebSocket `message_sequence` support are present. The reported sensor rate remains configured rather than measured, and timing jitter is not reported. |
| Orientation correctness | **Partial** | The filter emits quaternions and the frame convention/yaw drift are documented. Static six-orientation and positive/negative axis-rotation behavior still requires physical validation. |
| Gyro calibration workflow | **Partial** | The UI exposes progress, cancellation, outcome, and bias summary; firmware persists validated calibration. Rejection thresholds remain fixed project heuristics, and physical stationary/noise behavior is not verified. |
| Wi-Fi setup and status | **Partial** | WPA2 AP startup exists, but credentials are hard-coded, the event handler is empty, and there is no user setup flow or live Wi-Fi status reporting. |
| HTTP configuration | **Partial** | `GET /api/config` reports the initial settings. `POST /api/config` rejects changes, so settings cannot currently be changed through the API. |
| HTTP calibration and reset routes | **Partial** | Gyro start and orientation reset work by requesting firmware state changes. Accelerometer calibration explicitly returns `not_implemented`; calibration reset is provided at `/api/calibration/reset` rather than the wiki's proposed route set. |
| WebSocket protocol robustness | **Partial** | Versioned protocol, runtime frontend validation, basic command validation/acknowledgements, and stream message sequencing are present. Additional command coverage and end-to-end hardware validation remain. |
| Automated verification | **Partial** | Frontend tests, lint, production build, and the combined firmware/filesystem build passed in this session. Physical integration and firmware Unity test execution remain outstanding. |

## Not implemented or not verified

| Wiki area | Status | Missing capability |
|---|---|---|
| Six-position accelerometer calibration | **Not implemented** | The UI keeps this workflow unavailable until the firmware procedure and validation are implemented. |
| Hardware verification | **Not verified** | Physical I2C behavior, measured sample-rate validation, axis directions, and full ESP32-to-browser WebSocket behavior still require the connected device. |
| Advanced vibration analysis | **Not implemented** | No FFT workflow or documented frequency analysis. This is a later/advanced wiki feature, not an MVP blocker. |
| Station-mode Wi-Fi, absolute position, and magnetometer heading | **Out of scope** | The wiki describes station mode as later work and correctly excludes reliable absolute position and drift-free yaw for an MPU6050-only system. |

## MVP checklist

This condensed checklist follows the wiki's [MVP definition](../IMU-Lab-Wiki.md#15-definition-of-the-mvp).

- [x] Firmware code to detect/configure an MPU6050 and read raw measurements.
- [x] Firmware conversion to `g`, `°/s`, and `°C`.
- [x] Independent periodic sensor task and monotonic timestamps.
- [x] Gyroscope bias calibration core and NVS persistence.
- [x] Six-axis orientation filter with quaternion output.
- [x] WPA2 access-point startup.
- [ ] Confirmed stable sampling and measurement behavior on physical hardware.
- [ ] Complete and physically validate the orientation convention and model axes.
- [x] Build and serve the compiled frontend from SPIFFS.
- [x] Implement the validated, reconnecting browser telemetry client.
- [x] Implement dashboard, 3D viewer, live values and charts.
- [x] Implement end-user connection, sensor and calibration diagnostics.
- [ ] Implement six-position calibration; basic descriptive tests are present.
- [x] Implement bounded session recording, replay, and CSV/JSON export.
- [x] Run and record frontend automated tests, lint, production build, and firmware/filesystem build.
- [ ] Complete physical orientation, sensor, and ESP32-to-browser validation.
- [x] Yaw drift and lack of absolute position are documented in the firmware docs and telemetry warning.

## Evidence and verification notes

- Main firmware entry point: [app_main.cpp](../firmware/main/app_main.cpp).
- Firmware settings: [app_config.h](../firmware/main/app_config.h).
- Protocol and firmware notes: [firmware.md](./firmware.md).
- Hardware wiring notes: [hardware.md](./hardware.md).
- Requirements source: [IMU-Lab-Wiki.md](../IMU-Lab-Wiki.md).
- `cd web && npm test`: passed, 5 test files and 10 tests.
- `cd web && npm run lint`: passed.
- `cd web && npm run build`: passed; Vite reports a 939 kB minified 3D chunk
  (about 246 kB gzip). The larger renderer is dynamically loaded.
- `IDF_PATH=/home/joa/.espressif/v6.1.1/esp-idf bash tools/build-device.sh`:
  passed; firmware image `0xdef80` bytes and SPIFFS image `0x220000` bytes.
- `IDF_PATH=/home/joa/.espressif/v6.1.1/esp-idf cmake --build firmware/build --parallel 4`:
  passed after enabling ESP-IDF's post-handshake callback and registering
  clients only after a successful upgrade. Latest firmware image `0xdf180`
  bytes; 52% of the smallest app partition remains. This image has not been
  flashed.
- Browser check of the currently flashed device: the API reports a detected
  sensor and advancing sample sequence, while a WebSocket can open but the
  server reports zero registered clients and sends no frames. The new
  post-handshake registration fix still requires flashing and verification.
