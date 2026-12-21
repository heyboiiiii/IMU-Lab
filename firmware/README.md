# IMU Lab firmware

The firmware is an ESP-IDF C++ application for an ESP32 and MPU6050.

## Initial hardware

- ESP32 DevKit V1
- MPU6050 breakout
- SDA: GPIO 21
- SCL: GPIO 22
- I2C address: 0x68
- 3.3 V supply only unless the exact breakout explicitly supports another supply

Do not assume that a breakout board is 5 V tolerant. Verify its regulator and logic-level circuitry before powering it.

## Firmware behavior

- 100 Hz MPU6050 acquisition
- 40 Hz initial WebSocket telemetry target
- ±2 g accelerometer range
- ±250 °/s gyroscope range
- Wi-Fi WPA2 access point named `IMU-Lab-Device`
- Default access point password: `imulab123`
- Local dashboard address: `http://192.168.4.1`

## Build

ESP-IDF must be installed and exported:

```sh
cd firmware
idf.py set-target esp32
idf.py build
idf.py flash
idf.py monitor
```

Do not run `set-target` or `flash` unless the board target and serial port have been confirmed.

## Endpoints

- `GET /api/health`
- `GET /api/status`
- `GET /api/config`
- `POST /api/config`
- `POST /api/calibration/gyro`
- `POST /api/calibration/reset`
- `POST /api/calibration/accelerometer`
- `POST /api/orientation/reset`
- `WebSocket /ws`

Gyro calibration collects five seconds of data on the stable initial implementation. The 2 °/s mean and 1 °/s standard-deviation rejection thresholds are project heuristics, not sensor specifications.
