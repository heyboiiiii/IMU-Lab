# Firmware architecture and protocol

## Sampling

The sensor task independently reads the MPU6050 at 100 Hz. It timestamps valid reads with the ESP32 monotonic timer and calculates `dt` from elapsed time.

The initial full-scale settings are:

- Accelerometer: ±2 g
- Gyroscope: ±250 °/s
- I2C: 400 kHz
- Digital low-pass filter: 44 Hz sample setting

Failed I2C reads are not converted into zero measurements. They increment the I2C error counter and set the latest sensor status to unavailable.

## Units

- Accelerometer: g
- Gyroscope: degrees per second
- Temperature: degrees Celsius
- Timestamp: ESP32 monotonic microseconds

## Coordinate convention

The JSON quaternion uses W, X, Y, Z components. The filtered rotation represents sensor/body coordinates converted toward a right-handed world frame. Euler roll, pitch, and yaw are display/debug values. Yaw is a relative estimate and drifts because the MPU6050 has no magnetometer.

## Telemetry message

```json
{
  "protocol_version": 1,
  "type": "telemetry",
  "sequence": 1842,
  "message_sequence": 736,
  "timestamp_us": 123456789,
  "sample_rate_hz": 100,
  "accel_g": {"x": 0.0, "y": 0.0, "z": 1.0},
  "gyro_dps": {"x": 0.0, "y": 0.0, "z": 0.0},
  "temperature_c": 28.4,
  "orientation": {
    "quaternion": {"w": 1.0, "x": 0.0, "y": 0.0, "z": 0.0},
    "euler_deg": {"roll": 0.0, "pitch": 0.0, "yaw": 0.0}
  },
  "quality": {
    "sensor_ok": true,
    "calibrated": false,
    "yaw_drift_warning": true
  }
}
```

## WebSocket commands

Commands are JSON objects containing `protocol_version` and `command`.

Supported commands:

- `reset_orientation`
- `start_gyro_calibration`

`GET /api/status` reports gyro-calibration status, sample progress, target count,
and accepted bias. `POST /api/calibration/gyro/cancel` cancels a running
calibration without replacing the prior accepted bias.

Unknown commands, unsupported protocol versions, and malformed JSON are rejected with an acknowledgement.

## Gyroscope calibration

Place the sensor stationary on a stable surface. Calibration collects 500 samples in the initial implementation. The average gyro reading becomes the bias. A mean outside the 2 °/s heuristic threshold or an axis standard deviation outside the 1 °/s heuristic threshold rejects the result.

The previous valid calibration remains active while calibration is running or fails. Accepted calibration is saved in the `imu-cal` NVS namespace.

## Web application assets

Build the frontend with `npm --prefix web ci` once, then use
`bash tools/build-device.sh` with the ESP-IDF environment exported to build the
Vite bundle and SPIFFS image. The build does not flash the device. SPIFFS is
mounted without auto-formatting so a mount error cannot silently erase assets.
