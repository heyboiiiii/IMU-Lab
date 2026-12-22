# IMU Lab

IMU Lab is a small, standalone motion-sensor dashboard built with an ESP32 and
MPU6050. The ESP32 samples the sensor and hosts the web interface over a local
Wi-Fi access point, so the system does not need an internet connection.

![IMU Lab live dashboard](docs/images/dashboard.png)

## Features

- Real-time accelerometer, gyroscope, temperature, and orientation readings
- Quaternion-based 3D sensor visualization with labeled axes
- Live measurement charts and device diagnostics
- Stationary gyroscope bias calibration
- Recording, replay, and CSV/JSON export
- Local ESP32-hosted React dashboard
- Versioned WebSocket telemetry with sequence-gap detection

## Hardware

The initial setup uses:

| Part | Initial value |
|---|---|
| Microcontroller | ESP32 DevKit V1 |
| Sensor | MPU6050 |
| SDA | GPIO 21 |
| SCL | GPIO 22 |
| I2C address | 0x68 |
| Accelerometer range | ±2 g |
| Gyroscope range | ±250 °/s |
| Sensor sample rate | 100 Hz |

Use 3.3 V for the MPU6050 unless the exact breakout board documentation states
that it supports another supply voltage. Short, well-connected I2C wiring is
recommended, and ESP32 GPIO pull-ups must use a safe logic level.

See [hardware wiring](docs/hardware.md) for the wiring table and electrical
precautions.

## How to use

1. Wire the MPU6050 to the ESP32.
2. Build and flash the firmware and frontend.
3. Connect a computer or phone to the `IMU-Lab-Device` Wi-Fi access point.
4. Open `http://192.168.4.1` in a browser.

The access point uses:

- SSID: `IMU-Lab-Device`
- Password: `imulab123`

> The current credentials are suitable for a local prototype only. They are
> stored in firmware and are not intended for public or untrusted networks.

## Build

### Firmware

ESP-IDF must be installed and exported. Build the firmware from the repository
root:

```sh
idf.py -C firmware set-target esp32
idf.py -C firmware build
```

Confirm the board target and serial port before flashing. The flash command is
not included here because it depends on the connected device.

### Frontend development

```sh
cd web
npm ci
npm run dev
```

Set `VITE_DEVICE_ORIGIN` in `.env.local` to the ESP32 address when developing
outside the ESP32-hosted page.

### Build and package for the ESP32

With ESP-IDF exported, run:

```sh
bash tools/build-device.sh
```

This builds the Vite dashboard and then generates the firmware and SPIFFS
images. It does not flash the board.

Useful project guides:

- [Firmware and protocol](docs/firmware.md)
- [Web application](docs/web-app.md)
- [Telemetry protocol](docs/telemetry-protocol.md)
- [Implementation status](docs/implementation-status.md)
- [Project wiki](IMU-Lab-Wiki.md)

## Limitations

The MPU6050 is a 6-axis sensor: it has a 3-axis accelerometer and 3-axis
gyroscope, but no magnetometer. Roll and pitch can be estimated with gravity,
while yaw is a relative estimate that will drift over time. Absolute position
is not measured or inferred reliably from this sensor.

See [implementation status](docs/implementation-status.md) for the complete
implemented, partial, and remaining work list. Physical axis, orientation,
sampling, and ESP32-to-browser behavior still require connected-hardware
validation.
