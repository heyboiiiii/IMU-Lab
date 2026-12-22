# Web application

The dashboard is a React + TypeScript + Vite application hosted by the ESP32
from its SPIFFS partition. It has no runtime CDN, cloud, font, or analytics
dependency.

## Development

```sh
cd web
npm ci
cp .env.example .env.local
npm run dev
```

Set `VITE_DEVICE_ORIGIN` in `.env.local` to the ESP32 address when using Vite's
development server. Vite proxies `/api` and `/ws` so the browser does not need
cross-origin access to the device. When served from the ESP32, requests are
same-origin and no override is needed.

## Production build and packaging

With the ESP-IDF environment exported, run from the repository root:

```sh
bash tools/build-device.sh
```

The script builds `web/dist`, then invokes the configured ESP-IDF project
build. The firmware CMake project generates the `storage` SPIFFS image from
that directory and includes it in the flash target. Hashed JavaScript and CSS
assets are also gzip-compressed; the HTTP server negotiates gzip using the
browser's `Accept-Encoding` header and falls back to the uncompressed file.
The script does not flash the board. Flash with the repository's normal ESP-IDF workflow only after
confirming the target and serial port.

The partition is `0x220000` bytes. Check the generated image/build output on
each release; partition overhead means the nominal size is not all available
for files. The app uses a procedural sensor-board model rather than a large
downloaded 3D asset.

## User-facing areas

- **Live monitor:** device/stream/sensor status, quaternion-driven 3D view,
  acceleration and gyro readings/charts, firmware quality counters, and yaw
  drift warning. The 3D viewer has temporary X/Y/Z view-correction buttons;
  one mapping can be active at a time, and it resets when leaving Live monitor
  or reloading. Corrections remap the rendered rotation basis while preserving
  the neutral pose; telemetry, measurements, and recorded data remain unchanged.
- **Calibration:** stationary gyro-bias workflow with progress, accepted
  bias, rejection state, cancellation, and reset. Six-position accelerometer
  calibration stays unavailable until firmware support exists.
- **Test laboratory:** ten-second descriptive stationary statistics, live
  qualitative axis response, and separate firmware/network diagnostics. No
  universal pass/fail limits are invented.
- **Sessions:** up to three in-memory sessions, each capped at 12,000 samples,
  with CSV and JSON export including units and device context. Reloading the
  page clears sessions.

## Verification

```sh
npm test
npm run lint
npm run build
```

The tests cover runtime telemetry validation, quaternion mapping, stream gap
handling, connection retry behavior, descriptive statistics, and export
shapes. The latest run passed all 10 tests, lint, and the production build.
The combined `tools/build-device.sh` build also passed; it generated the
`0x220000`-byte SPIFFS image and an ESP32 application image with 52% of the
smallest app partition remaining.

The production build dynamically loads the 3D renderer. Its minified chunk is
about 939 kB (246 kB gzip); the full `web/dist` output is about 1.6 MB before
filesystem overhead. A passing build or test suite does not validate physical
sensor axes or end-to-end live telemetry. Confirm the six static orientations
and positive/negative rotations on connected hardware, then verify the served
dashboard receives `/ws` telemetry after flashing the current firmware and
filesystem images.
