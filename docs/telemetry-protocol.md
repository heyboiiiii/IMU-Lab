# Telemetry and browser protocol

The ESP32 hosts both the application and its API. The browser uses same-origin
HTTP and WebSocket requests; development mode can proxy those requests to a
device configured with `VITE_DEVICE_ORIGIN`.

## WebSocket telemetry, protocol version 1

Each text frame contains one JSON telemetry object:

```json
{
  "protocol_version": 1,
  "type": "telemetry",
  "sequence": 1842,
  "message_sequence": 736,
  "timestamp_us": 123456789,
  "sample_rate_hz": 100,
  "accel_g": { "x": 0.012, "y": -0.018, "z": 0.998 },
  "gyro_dps": { "x": 0.21, "y": -0.08, "z": 0.03 },
  "temperature_c": 28.4,
  "orientation": {
    "quaternion": { "w": 0.998, "x": 0.012, "y": -0.018, "z": 0.045 },
    "euler_deg": { "roll": 1.4, "pitch": -2.1, "yaw": 5.2 }
  },
  "quality": {
    "sensor_ok": true,
    "calibrated": true,
    "yaw_drift_warning": true,
    "i2c_error_count": 0,
    "missed_deadline_count": 0
  }
}
```

- `sequence` is the monotonically increasing sensor-sample sequence. The
  firmware samples at 100 Hz and streams at 40 Hz, so normal downsampling
  causes this value to skip. Those skips are not WebSocket packet loss.
- `message_sequence` counts outgoing telemetry frames. The frontend uses this
  value to detect missing frames; it is additive to the version-1 contract.
- Older version-1 firmware that does not send `message_sequence` remains
  visualizable, but the browser reports WebSocket gap detection as unavailable.
- `timestamp_us` is the ESP32 monotonic sample timestamp. It is not wall-clock
  time.
- `sample_rate_hz` currently reports the configured sensor rate, not a measured
  rate. The browser separately estimates the received WebSocket message rate.
- Acceleration is in `g`, angular velocity in degrees/second, temperature in
  degrees Celsius, and Euler angles in degrees.
- The quaternion is ordered `w, x, y, z` and represents the documented
  sensor/body-to-world rotation. The viewer normalizes it and maps it to
  Three.js `(x, y, z, w)` in one adapter.
- The MPU6050 has no magnetometer: yaw is a drifting relative estimate, and
  absolute position is not provided.

The browser validates parsed JSON at runtime. Unsupported versions, malformed
or non-finite fields, invalid quaternions, stale sequences, and non-telemetry
messages are not used for visualization or recording. Invalid frames are
counted and surfaced in the UI.

## HTTP status and configuration

`GET /api/status` returns the protocol and firmware versions, sensor detection,
calibration state, sensor sample sequence, firmware I2C/deadline counters,
WebSocket client count, and gyro-calibration progress when supported.

`GET /api/config` returns configured sensor and telemetry rates, ranges, and
I2C frequency. `POST /api/config` currently rejects configuration changes;
the UI therefore does not present controls that imply settings can be changed.

## Commands and acknowledgements

Supported HTTP actions:

- `POST /api/orientation/reset`
- `POST /api/calibration/gyro`
- `POST /api/calibration/gyro/cancel`
- `POST /api/calibration/reset`

The WebSocket command interface also accepts protocol-version-1
`reset_orientation` and `start_gyro_calibration` commands and acknowledges
acceptance or rejection. The dashboard currently uses HTTP for these actions.
No arbitrary register writes or unrestricted device controls are exposed.

Gyroscope calibration collects 500 samples over approximately five seconds.
The current acceptance limits are firmware project heuristics, not sensor
specifications. Rejected or cancelled runs do not replace the previous valid
calibration.
