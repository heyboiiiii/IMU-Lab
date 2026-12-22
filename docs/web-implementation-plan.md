# Web application implementation plan

This plan turns the web application described in the
[project wiki](../IMU-Lab-Wiki.md) into a staged implementation that stays
aligned with the ESP32 firmware. The implementation is now present and its
frontend and firmware/filesystem builds have passed; physical sensor axes and
full device-to-browser telemetry still require hardware validation.

## Implementation result

- The React dashboard, runtime-validated device client, charts, procedural 3D
  sensor model, calibration controls, descriptive tests, and bounded session
  recording/export are implemented under `web/`.
- The firmware serves the Vite bundle from SPIFFS, including compressed assets,
  SPA fallback, and calibration progress/cancellation. `tools/build-device.sh`
  builds both the application and filesystem image without flashing.
- Telemetry remains protocol version 1; `message_sequence` was added to
  distinguish downsampled WebSocket-frame gaps from the 100 Hz sensor sample
  sequence.
- The combined frontend/firmware/filesystem build and frontend tests/lint pass.
  The generated SPIFFS image is `0x220000` bytes, matching the partition size.
- Six-position accelerometer calibration, configuration writes, and physical
  axis/orientation verification remain outstanding. The device was not flashed
  as part of this implementation.

Being able to open `http://192.168.4.1` confirms that the device is reachable;
it does not yet confirm that it serves the planned application bundle.

## Goals and boundaries

Deliver a local-first, responsive engineering dashboard that works from the
ESP32 access point without internet access. The browser owns presentation,
interaction, short-term chart history, test workflows, and session export.
Firmware remains responsible for sensor sampling, calibration computation,
timestamps, and orientation estimation.

Keep the first implementation focused on the wiki's dashboard, 3D orientation,
live telemetry, gyro calibration, basic tests, and short in-memory recordings.
Do not add cloud services, absolute position, drift-free yaw, accelerometer
six-position calibration, or advanced FFT analysis until their prerequisites
are implemented and validated.

## Proposed frontend structure

```text
web/
├── index.html
├── package.json
├── vite.config.ts
└── src/
    ├── app/                 # App shell, navigation, page composition
    ├── components/          # Shared status, measurement, and control UI
    ├── features/
    │   ├── dashboard/
    │   ├── orientation/
    │   ├── telemetry/
    │   ├── calibration/
    │   ├── tests/
    │   └── sessions/
    ├── services/            # HTTP API and WebSocket lifecycle
    ├── types/               # Protocol and domain types
    ├── lib/                 # Runtime parsing, units, export helpers
    └── styles/
```

Use React, strict TypeScript, and Vite. Use React Three Fiber for the
Three.js scene, uPlot for time-series charts, and Tailwind CSS in line with the
wiki. Before adding packages, check compatibility, licenses, bundle impact, and
the existing lockfile/package-manager choice. Bundle all assets locally; do
not load fonts, scripts, or other resources from a CDN.

## Delivery sequence

### 1. Lock down the browser/device contract

1. Treat the current firmware telemetry and route implementations as the
   starting contract; document the actual shapes in a protocol module and
   protocol document.
2. Verify fields and edge cases against firmware output. Parse WebSocket data
   from `unknown`; reject malformed JSON, unsupported protocol versions,
   unexpected message types, non-finite values, invalid/near-zero quaternions,
   and stale sequence numbers.
3. Use same-origin HTTP for status/config/actions and derive `ws:` or `wss:`
   from the page URL for `/ws`; do not hardcode the device IP.
4. Record contract gaps before building controls: calibration progress/result
   reporting, command acknowledgement correlation, and configuration support
   need firmware/API work before the UI can promise those behaviors.

**Exit check:** Protocol parsing tests cover valid telemetry, malformed input,
unsupported versions, invalid orientation, and sequence gaps.

### 2. Build the application shell and connection service

Create the Vite/React entry point, responsive app shell, navigation, shared
types, and a device service with explicit API and WebSocket states. The service
should fetch `/api/status`, manage one socket instance, reconnect with bounded
backoff, clean up timers/listeners, and report message freshness, sequence
gaps, and reconnects. A temporary connection failure must not be presented as a
failed sensor.

Keep connection ownership outside visual components. Keep live sample history
bounded, and avoid re-rendering the whole dashboard for each telemetry packet.

**Exit check:** Connection states and reconnect behavior are tested with mocked
HTTP/WebSocket inputs; the dashboard distinguishes device reachability,
WebSocket connectivity, sensor detection, and stale telemetry.

### 3. Implement the live dashboard and orientation viewer

Build the primary dashboard around real telemetry:

- A large sensor-body model with labeled body axes and a separate world
  reference frame.
- An orientation reset action using the supported HTTP route.
- Current acceleration, gyro, temperature, roll, pitch, yaw, sample rate,
  calibration state, and visible firmware quality counters.
- Acceleration and gyro charts with units and an adjustable visible time
  window; chart data must be bounded.
- Clear empty, loading, disconnected, stale-data, warning, and error states.

Use the incoming normalized quaternion as the orientation source. Convert the
wire order `w, x, y, z` explicitly to Three.js `(x, y, z, w)` in one adapter.
Do not scatter axis swaps or sign changes through model components. Keep display
interpolation separate from received and recorded samples. Label yaw as a
drifting estimate and state that absolute position is not provided.

Before calling the 3D mapping correct, check the documented frame convention
against all six static sensor orientations and positive/negative rotations
around each axis using the physical unit. A smooth animation alone is not
validation.

**Exit check:** Unit tests cover quaternion mapping and invalid inputs; live
hardware checks confirm expected axis/sign response before visual polish is
accepted.

### 4. Add calibration and repeatable bench tests

First implement the gyro workflow against the existing API, with setup
instructions, an accepted/running state, and explicit error/rejection feedback.
Do not imply progress or a result that the API cannot provide. Extend firmware
status/protocol responses to expose calibration progress, completion, rejection
reason, and applied bias before presenting a full progress/result UI.

Add the stationary-noise, gyro-bias, axis-response, and communication/sampling
workflows using browser-received samples. Show measurements and statistics;
only report pass/warn/fail when documented, configurable criteria exist.
Clearly distinguish network message loss from firmware sampling/I2C errors.

Keep six-position calibration unavailable until the firmware procedure,
validation, persistence, and result contract are implemented. Keep
configuration controls unavailable while `POST /api/config` rejects changes.

**Exit check:** Test-state transitions and error paths are covered; displayed
results are derived from captured data and do not invent universal thresholds.

### 5. Add short-session recording and export

Implement start/stop recording in browser memory. Capture received samples as
received, including timestamps, sequence numbers, orientation, quality flags,
and gaps. Store session metadata available from the device (protocol and
firmware versions, configuration, calibration state) and browser start/end
times. Show the recording's memory/sample limit and handle reaching it
explicitly.

Export flat CSV columns with explicit units and JSON with session metadata and
events. Add basic replay only after recorded samples can be selected without a
live device connection. Do not write high-rate sessions to ESP32 flash or add
IndexedDB until persistence is requested and designed.

**Exit check:** Export tests verify headers/units, metadata, gap and invalid-data
handling, and that replay uses recorded values rather than fabricated samples.

### 6. Package and serve the production application from the ESP32

Add a reproducible web production build and asset-packaging step that places
Vite output into the existing SPIFFS image flow. Update the HTTP root/static
handlers to serve the built entry point and assets with correct content types,
including SPA fallback behavior without masking API/WebSocket routes. Preserve
the current API behavior and return clear 404s for missing assets.

Measure the compressed and uncompressed build output and the generated SPIFFS
image against the partition's real usable capacity. Keep dependencies and 3D
assets small. Verify the app loads from `192.168.4.1`, refreshes correctly,
works without internet, and remains available after a device power cycle.

**Exit check:** A clean production build can be packaged and served locally;
browser network inspection shows no external requests, and the complete
dashboard connects to `/ws` from the ESP32.

## Verification gates

- **Frontend automated tests:** protocol parsing, units/angles, quaternion
  mapping, sequence gaps, connection/reconnect lifecycle, calibration/test
  states, and recording/export.
- **Frontend build/type check:** use only scripts declared in `web/package.json`.
- **Firmware validation:** build and focused tests when API or static serving
  changes; do not flash without confirming target/port and authorization.
- **Hardware validation:** confirm sensor present, no recurring I2C failures,
  correct units, all six static orientations, both rotation directions on each
  axis, and reconnect behavior with the sensor continuing to sample.
- **Packaging validation:** record measured bundle/image sizes and available
  partition headroom; do not infer capacity from the partition table alone.

## Completion criteria

The web MVP is ready when a user can connect to the ESP32 AP, load the complete
dashboard locally, see validated live measurements and diagnostics, observe a
physically verified quaternion-driven model, reset orientation, run the
supported gyro calibration workflow and basic tests, and record/export a
bounded session. Yaw drift, accelerometer limitations during dynamic motion,
and the absence of absolute position must remain visible in the UI.

## Wiki alignment

This plan follows the web application and dashboard requirements in wiki
Sections 7–10, the development roadmap in Section 14, and the MVP checklist in
Section 15. The wiki remains the product specification; this document records
the implementation order, current integration gaps, and verification gates.
