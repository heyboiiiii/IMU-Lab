# IMU Lab — Project Wiki

> **A standalone, browser-based motion-sensor testing and visualization platform powered by an ESP32 and an MPU6050.**
>
> **Project status:** Planning / initial architecture  
> **Initial hardware:** ESP32 development board + MPU6050  
> **Initial network model:** ESP32-hosted Wi-Fi access point + local web dashboard  
> **Primary goal:** Real-time IMU visualization, measurement, calibration, and basic diagnostics.

---

## 1. Project overview

### 1.1 What is IMU Lab?

IMU Lab is an embedded electronics and software project that turns an ESP32 connected to an MPU6050 inertial measurement unit (IMU) into a small, self-contained sensor laboratory.

The ESP32 reads the MPU6050, processes its measurements, estimates the sensor's orientation, and hosts a web application. A user connects to the ESP32 over Wi-Fi and opens the dashboard in a browser. The dashboard displays a 3D model that follows the physical movement of the sensor, live measurement graphs, sensor status, calibration tools, and test results.

The project is not intended to be only a 3D demo. Its purpose is to provide practical tools for observing and evaluating the behavior of an IMU: how it responds to movement, how noisy its measurements are, how much bias it has while stationary, how stable its orientation estimate is, and whether measurements are being sampled and transmitted consistently.

The first version will focus on one sensor model (MPU6050) and one microcontroller family (ESP32). The software architecture should nevertheless keep the sensor driver, orientation algorithm, communication protocol, and frontend separate so that additional sensors or microcontrollers can be supported later.

### 1.2 Main objective

Design and implement a low-cost, portable, standalone tool that allows a developer or electronics student to:

1. Observe the MPU6050's accelerometer and gyroscope measurements in real time.
2. Visualize the estimated orientation of the physical sensor in an interactive 3D environment.
3. Understand the difference between raw sensor measurements and processed orientation data.
4. Calibrate sensor offsets and evaluate measurement noise and bias.
5. Run repeatable tests to examine basic sensor behavior.
6. Record measurement sessions and export their data for later analysis.
7. Access all of these capabilities from a browser without requiring an external server, cloud account, or internet connection.

### 1.3 Design principles

- **Standalone:** The ESP32 serves the web application and the live data. Internet access must not be required for normal operation.
- **Real-time:** Sensor acquisition and orientation estimation run independently of browser rendering.
- **Observable:** Display raw measurements, processed measurements, units, sampling rate, and connection status. Do not hide the data behind the 3D model.
- **Reproducible:** Tests should have explicit procedures, durations, settings, and recorded results.
- **Honest about accuracy:** Show measurement limitations and warnings. Do not describe an estimate as an absolute measurement.
- **Modular:** Hardware access, calibration, sensor fusion, networking, and UI rendering should be independently testable.
- **Expandable:** New IMUs, external reference sensors, and test routines should be addable without redesigning the entire application.

---

## 2. Important scope and MPU6050 limitations

### 2.1 What the MPU6050 measures

The MPU6050 is a **6-axis IMU** containing:

- A three-axis accelerometer (X, Y, Z).
- A three-axis gyroscope (X, Y, Z).
- An internal temperature sensor.

It does **not** contain an integrated magnetometer. It therefore does not independently provide a stable magnetic heading. Its accelerometer and gyroscope can be combined to estimate orientation, but the yaw/heading estimate will drift over time because gyro errors accumulate and there is no magnetometer measurement to correct heading against the Earth's magnetic field.

The MPU6050 provides configurable accelerometer ranges of ±2 g, ±4 g, ±8 g, and ±16 g, and gyroscope ranges of ±250, ±500, ±1000, and ±2000 degrees per second. The initial configuration should use ±2 g and ±250 °/s unless testing shows that the expected movement exceeds those ranges. Higher ranges avoid saturation but reduce measurement resolution.

### 2.2 Orientation is not position

This distinction must be clear throughout the application:

- **Orientation** describes how the sensor is rotated: roll, pitch, and yaw (or, internally, a quaternion).
- **Position** describes where the sensor is located in space: X, Y, and Z coordinates.

The MPU6050 can support an orientation estimate from accelerometer and gyroscope data. It cannot provide reliable absolute 3D position by itself. Estimating position by integrating acceleration once to obtain velocity and again to obtain position causes errors to grow rapidly due to bias, noise, and small measurement errors.

Therefore:

- The first release will show **orientation**, acceleration, angular velocity, and relative motion-related measurements.
- It will not claim to show accurate absolute position or a reliable 3D trajectory in physical space.
- A future position-tracking experiment would require additional references or constraints, such as optical tracking, UWB, GPS in suitable environments, wheel odometry, or other external measurements. Even then, the system would need a state-estimation approach designed for that hardware.

### 2.3 Coordinate-system and accuracy caveats

The application must define one consistent coordinate convention and document it. The sensor's physical X/Y/Z axes depend on how the module is mounted. A board rotated relative to the 3D model needs a mounting offset or an explicit axis-mapping configuration.

The live viewer may provide view-only, right-handed axis-basis corrections for a differently mounted board. Apply a single selected rotation-basis change to the orientation relative to its neutral pose, so the model's initial alignment is preserved while rotation axes are remapped. This visualization setting must not modify raw measurements, telemetry, or recordings.

The accelerometer measures specific force, including the gravity-related component when the sensor is stationary. During strong linear acceleration, vibration, or impact, the accelerometer is not a clean gravity-only reference. This can temporarily reduce the accuracy of tilt correction.

The dashboard should label yaw as an estimate that can drift. A displayed quaternion does not remove the physical limitations of the sensor.

---

## 3. Target users and use cases

IMU Lab is intended for:

- Students learning embedded systems, electronics, and inertial sensors.
- Developers prototyping motion-controlled devices.
- Engineers performing initial bench checks on MPU6050 modules.
- Hobbyists experimenting with robotics, balancing systems, gesture detection, and motion logging.

Example use cases:

1. Place the module on a table and inspect accelerometer values, gyro bias, and stationary noise.
2. Rotate the module by hand and observe the 3D model respond.
3. Hold the sensor in six known orientations to check accelerometer offset and scale behavior.
4. Rotate around one axis and examine gyro response and axis mapping.
5. Record a movement sequence, replay the measurements, and compare raw data with filtered output.
6. Expose the module to vibration and inspect its time-domain and frequency-domain response.

IMU Lab is an educational and prototyping instrument. It is not a certified calibration instrument, a safety-critical device, or a substitute for a traceable laboratory reference.

---

## 4. System architecture

### 4.1 High-level architecture

```mermaid
flowchart TD
    A[MPU6050 IMU] -->|I2C| B[ESP32 Firmware]
    B --> C[Sensor Driver]
    C --> D[Raw Measurements]
    D --> E[Calibration and Filtering]
    E --> F[6-Axis Orientation Estimator]
    D --> G[Telemetry Publisher]
    F --> G
    B --> H[HTTP Server]
    H --> I[Static Web App in Flash]
    G -->|WebSocket| J[Browser Dashboard]
    I --> J
    J --> K[3D Orientation View]
    J --> L[Live Graphs]
    J --> M[Calibration and Tests]
    J --> N[Session Recording and Export]
```

### 4.2 Responsibilities by layer

| Layer | Main responsibility | Runs on |
|---|---|---|
| Sensor hardware | Measures acceleration, angular velocity, and temperature | MPU6050 |
| Sensor driver | Configures registers and reads raw samples | ESP32 |
| Signal processing | Converts counts to physical units, applies offsets and filters | ESP32 |
| Orientation estimator | Estimates attitude using accelerometer + gyroscope | ESP32 |
| Network service | Hosts the dashboard and streams telemetry | ESP32 |
| Frontend | Displays measurements, controls tests, and records sessions | Browser |
| 3D renderer | Rotates the virtual sensor model using orientation data | Browser / WebGL |
| Data export | Converts recorded browser data to CSV or JSON | Browser |

### 4.3 Key architecture decision

The ESP32 should be responsible for reliable sampling and orientation estimation. The browser should be responsible for visualization, user interaction, test presentation, and session export.

Do not make the browser calculate the only orientation estimate from a stream that may arrive irregularly over Wi-Fi. Network jitter and browser scheduling should not change the sensor's sampling interval. The ESP32 should timestamp samples and calculate orientation using the actual elapsed time between samples.

---

## 5. Hardware

### 5.1 Required components

| Component | Recommendation | Purpose |
|---|---|---|
| Microcontroller | ESP32 development board; ESP32-S3 with at least 8 MB flash is a good option when choosing a new board | Sensor acquisition, processing, Wi-Fi, and web server |
| IMU | MPU6050 breakout module | Six-axis motion sensing |
| Connections | Short jumper wires or a small soldered prototype board | I2C and power connections |
| USB cable | Suitable data cable for the selected ESP32 board | Power, firmware flashing, and serial logs |

A standard ESP32 development board is sufficient for the first prototype. An ESP32-S3 with more flash gives additional room for the web assets, but is not required for the basic functionality.

### 5.2 Optional components for later versions

- A push button connected to a GPIO for starting a calibration or resetting the orientation.
- An LED for power, sensor status, or Wi-Fi connection state.
- A small enclosure to keep the sensor axes and mounting orientation consistent.
- A precision reference or mechanical fixture for repeatable rotation tests.
- An external magnetometer in a future hardware revision if a heading reference is required.
- An external storage device only if long-term logging must take place on the hardware rather than in the browser.

### 5.3 Example wiring

The following pin assignment is a common starting point for a classic ESP32 DevKit. GPIO selection can be changed in firmware configuration.

| MPU6050 module | ESP32 DevKit example | Notes |
|---|---|---|
| VCC | 3V3 | Use 3.3 V unless the breakout board documentation explicitly specifies another supported supply input. |
| GND | GND | Grounds must be common. |
| SDA | GPIO 21 | I2C data. |
| SCL | GPIO 22 | I2C clock. |
| INT | GPIO 27 (optional) | Data-ready interrupt; optional for the first prototype. |
| AD0 | GND (or module default) | Usually selects I2C address 0x68 when low; high selects 0x69. |

**Electrical precautions:**

- The MPU6050 IC supply specification is approximately 2.375–3.46 V. Do not assume every breakout module is 5 V tolerant. Some breakout boards include a regulator or level shifting; others do not. Check the exact board schematic.
- I2C pull-up resistors must pull SDA and SCL to a voltage safe for the ESP32 and MPU6050. Avoid 5 V pull-ups on ESP32 GPIO pins.
- ESP32 I2C pins are configurable. The example GPIO numbers are not mandatory.
- Keep I2C wires reasonably short during initial tests. Long wires and poor pull-ups can cause communication errors.

### 5.4 Initial sensor configuration

Start with conservative settings, then make the ranges configurable from firmware and the web interface.

| Setting | Initial value | Reason |
|---|---:|---|
| I2C address | 0x68 (verify with scan) | Typical AD0-low address; firmware probes I2C addresses 0x68 and 0x70 and accepts WHO_AM_I values 0x68 or 0x70. I2C address 0x70 is nonstandard for the MPU6050. |
| I2C clock | 400 kHz, if wiring is reliable | Fast-mode I2C supported by the sensor and ESP32 |
| Accelerometer range | ±2 g | Highest sensitivity for ordinary hand-held motion |
| Gyroscope range | ±250 °/s | Highest sensitivity for slower rotation |
| Sensor sample rate | 100 Hz initially | Good starting point for a responsive demo |
| Orientation update rate | Every valid sensor sample | Avoid unnecessary down-sampling before fusion |
| WebSocket telemetry | 25–50 messages/s initially | Sufficient for a smooth UI without sending every internal sample |

A later performance test can evaluate 200 Hz internal sampling and higher streaming rates. The actual achievable rate depends on sensor configuration, I2C transaction design, firmware scheduling, payload size, and Wi-Fi conditions.

---

## 6. Firmware

### 6.1 Recommended technologies

| Area | Technology | Why |
|---|---|---|
| Firmware framework | **ESP-IDF** | Official Espressif development framework with control over peripherals, tasks, networking, and memory |
| Language | C, with C++ modules where useful | Native ESP-IDF APIs are C; C++ can provide clean driver and algorithm abstractions |
| Build system | ESP-IDF CMake + `idf.py` | Native build, flash, monitor, and configuration workflow |
| I2C | ESP-IDF I2C master driver | Direct control over bus configuration and transactions |
| Wi-Fi | ESP-IDF Wi-Fi APIs | Access point and station modes |
| Web server | ESP-IDF HTTP Server component | Hosts static files and exposes HTTP endpoints |
| Live communication | WebSocket support in ESP-IDF HTTP Server | Full-duplex telemetry and browser commands |
| Static assets | ESP-IDF SPIFFS partition for the first release | Stores the compiled frontend in flash |
| Diagnostics | ESP-IDF logging + USB serial monitor | Firmware debugging and error reporting |

Use the ESP-IDF HTTP server's built-in WebSocket support rather than introducing another server stack in the first version. Enable the WebSocket configuration option in the ESP-IDF project configuration.

### 6.2 Firmware modules

Keep firmware responsibilities separated into modules. A suggested structure is:

```text
firmware/
├── CMakeLists.txt
├── sdkconfig.defaults
├── partitions.csv
├── main/
│   ├── CMakeLists.txt
│   ├── app_main.cpp
│   ├── app_config.h
│   ├── app_state.h
│   ├── sensor/
│   │   ├── mpu6050.cpp
│   │   ├── mpu6050.h
│   │   ├── mpu6050_registers.h
│   │   ├── sensor_types.h
│   │   └── sensor_task.cpp
│   ├── processing/
│   │   ├── calibration.cpp
│   │   ├── calibration.h
│   │   ├── low_pass_filter.cpp
│   │   ├── low_pass_filter.h
│   │   ├── orientation_filter.cpp
│   │   └── orientation_filter.h
│   ├── network/
│   │   ├── wifi_manager.cpp
│   │   ├── wifi_manager.h
│   │   ├── http_server.cpp
│   │   ├── http_server.h
│   │   ├── websocket.cpp
│   │   └── websocket.h
│   └── storage/
│       ├── filesystem.cpp
│       └── filesystem.h
└── README.md
```

The exact filenames can change; the important point is to keep the modules independent.

### 6.3 MPU6050 driver responsibilities

The driver should:

1. Initialize the I2C controller.
2. Probe I2C addresses 0x68 and 0x70, prioritizing the configured address. Accept WHO_AM_I values 0x68 or 0x70 at either address. I2C address 0x70 is nonstandard for the MPU6050.
3. Read and validate the device identity register where applicable.
4. Wake the MPU6050 from sleep mode.
5. Configure the accelerometer range, gyroscope range, digital low-pass filter, and sample-rate divider.
6. Read accelerometer, temperature, and gyroscope registers in a single burst where practical.
7. Detect I2C timeouts and failed reads.
8. Convert signed 16-bit register values into raw integer samples.
9. Expose sensor status and configuration to the rest of the firmware.

Keep the driver concerned with hardware communication. Do not put the web server or orientation algorithm inside the driver.

### 6.4 Sampling and task design

Use a dedicated FreeRTOS task for sensor acquisition and processing. The task should run at a predictable interval and should not wait for a browser connection.

Suggested flow per sample:

1. Wait until the next sampling deadline.
2. Read the MPU6050 registers.
3. Capture a monotonic timestamp from the ESP32.
4. Convert raw counts to g and degrees per second using the configured full-scale ranges.
5. Apply calibration offsets.
6. Calculate the real `dt` (elapsed seconds since the previous valid sample).
7. Update the orientation filter.
8. Publish the latest sample to a thread-safe telemetry buffer or queue.
9. Update counters for missed samples and I2C errors.

Do not use a browser timer or WebSocket send interval as the sensor sampling clock. Network transmission should consume the latest prepared data without controlling the sampling loop.

Use a queue, ring buffer, or protected latest-sample structure to pass data between the sensor task and networking task. Avoid holding a mutex while performing slow network operations.

### 6.5 Calibration and filtering

The firmware should maintain separate raw, calibrated, and filtered values.

**Gyroscope bias calibration**

- Ask the user to place the sensor on a stable surface and keep it completely still.
- Collect a configurable number of samples over a defined interval.
- Calculate the average gyro value for each axis.
- Store these values as gyro bias offsets.
- Reject or warn if the measured motion is too high during calibration.

**Accelerometer calibration**

The first release can provide a simple six-position calibration workflow. The sensor is placed with each axis pointing approximately up and down (+X, -X, +Y, -Y, +Z, -Z). The measurements can be used to estimate per-axis offset and scale correction. Clearly state that this is a basic calibration procedure, not a traceable calibration.

**Filtering**

- Start with the MPU6050's configurable digital low-pass filter.
- Consider a simple software low-pass filter for displayed raw channels if necessary.
- Keep filter settings visible and configurable.
- Avoid applying heavy smoothing that makes the 3D model feel delayed.
- Keep raw values available so users can compare them with filtered values.

Calibration values should be stored with a version number and the sensor configuration. Provide a way to reset them.

### 6.6 Orientation estimation

The first version should use a **6-axis sensor-fusion algorithm** that combines accelerometer and gyroscope data.

Recommended development path:

1. Implement and validate gyro integration for short intervals.
2. Add accelerometer-based tilt correction using a complementary filter.
3. Move to a Mahony or Madgwick 6-axis filter if a more complete quaternion-based estimator is desired.
4. Compare behavior with the sensor stationary, slowly rotating, and moving dynamically.

A quaternion should be the primary orientation representation sent to the browser. Euler angles (roll, pitch, yaw) can also be sent for display and debugging.

The filter must receive the actual elapsed time between samples. It should use gyroscope values in the units expected by the implementation (often radians per second) and normalized accelerometer values where required.

**Important:** Without a magnetometer, the algorithm cannot continuously correct absolute yaw/heading. The UI must show that yaw is relative and may drift. Accelerometer-based correction is most useful for roll and pitch when acceleration is dominated by gravity.

---

## 7. Networking and web server

### 7.1 Network modes

The device should support two possible modes. Implement access-point mode first.

**Mode A — Wi-Fi access point (MVP)**

- ESP32 creates its own Wi-Fi network, for example `IMU-Lab-XXXX`.
- The user connects a laptop or phone to this network.
- The user opens the ESP32's local address, for example `http://192.168.4.1`.
- The dashboard works without an internet connection.

**Mode B — Connect to an existing Wi-Fi network (later)**

- User configures an SSID and password.
- ESP32 connects as a station.
- Dashboard is opened using the assigned IP address or an mDNS hostname if mDNS is implemented.

Provide a clear connection status in the frontend. Do not assume that the browser and device are still connected simply because the page loaded successfully.

### 7.2 HTTP endpoints

Use HTTP for initial page delivery, status, configuration, and test commands. Suggested endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/` | Serve the dashboard entry page |
| `GET` | `/api/status` | Device, sensor, Wi-Fi, and firmware status |
| `GET` | `/api/config` | Read current sensor and stream configuration |
| `POST` | `/api/config` | Update allowed configuration values |
| `POST` | `/api/calibration/gyro` | Start gyro bias calibration |
| `POST` | `/api/calibration/accelerometer` | Start an accelerometer calibration workflow |
| `POST` | `/api/orientation/reset` | Reset the relative orientation reference |
| `GET` | `/api/health` | Lightweight health check |
| WebSocket | `/ws` | Live telemetry and browser-to-device commands |

These are proposed application routes, not built-in ESP-IDF endpoints. Validate every request and return structured error responses. Do not expose arbitrary register writes through the web API.

### 7.3 WebSocket responsibilities

Use one WebSocket endpoint for live telemetry and simple commands. The protocol must be versioned so that firmware and frontend changes can be coordinated.

Suggested message categories:

- `telemetry`: sensor measurements and orientation.
- `status`: sensor and connection state.
- `command`: browser request to start or stop a test, reset orientation, or change a supported setting.
- `ack`: acknowledgement or rejection of a command.
- `error`: structured error information.

For the first version, JSON is easier to inspect while debugging. If bandwidth or CPU usage becomes a problem at higher sample rates, consider a compact binary format later.

### 7.4 Example telemetry message

The following is an example contract. It is not a required final implementation, but the names and units should remain consistent across firmware and frontend.

```json
{
  "protocol_version": 1,
  "type": "telemetry",
  "sequence": 1842,
  "message_sequence": 736,
  "timestamp_us": 123456789,
  "sample_rate_hz": 100,
  "accel_g": {
    "x": 0.012,
    "y": -0.018,
    "z": 0.998
  },
  "gyro_dps": {
    "x": 0.21,
    "y": -0.08,
    "z": 0.03
  },
  "temperature_c": 28.4,
  "orientation": {
    "quaternion": {
      "w": 0.998,
      "x": 0.012,
      "y": -0.018,
      "z": 0.045
    },
    "euler_deg": {
      "roll": 1.4,
      "pitch": -2.1,
      "yaw": 5.2
    }
  },
  "quality": {
    "sensor_ok": true,
    "calibrated": true,
    "yaw_drift_warning": true
  }
}
```

**Protocol rules:**

- `sequence` is the monotonically increasing sensor-sample counter. Since the sensor sampling rate is higher than the WebSocket rate, this counter normally skips between telemetry frames. `message_sequence` increments for each outgoing telemetry frame and is used to detect missing WebSocket messages.
- Use a monotonic device timestamp, not wall-clock time, for sample timing.
- Document units in field names or protocol documentation.
- Define quaternion order explicitly. The example uses `w, x, y, z` in the JSON payload. Three.js uses constructor/component order `x, y, z, w`, so the frontend must map the values correctly.
- Define whether the quaternion maps sensor/body coordinates to world coordinates or the reverse. Choose one convention and do not change it silently.
- Document axis direction, handedness, and the initial reference orientation.
- Include `protocol_version` and increment it when a change breaks compatibility.
- Avoid sending verbose debug strings in every telemetry frame.

### 7.5 Static frontend hosting

Build the web frontend as a static application and copy its production output into the ESP32 filesystem image. The ESP32 HTTP server serves those files to the browser.

For the first release, ESP-IDF SPIFFS is a practical built-in option for a relatively small, mostly read-only set of web assets. Account for its limitations: it is a flat filesystem, it is not designed for real-time writes, and the filesystem should not be filled to its nominal partition capacity. Do not use SPIFFS for continuous high-rate telemetry logging. Keep recorded sessions in the browser and export them from there.

Compress static assets (gzip where supported by the serving implementation), keep the frontend bundle lean, and avoid large models or unnecessary dependencies.

---

## 8. Web application

### 8.1 Recommended technologies

| Area | Technology | Purpose |
|---|---|---|
| UI framework | **React + TypeScript** | Component-based interface and typed data contracts |
| Build tool | **Vite** | Local development server and production static build |
| Styling | **Tailwind CSS** | Responsive dashboard layout and consistent design system |
| 3D | **Three.js** | WebGL rendering of the sensor model and coordinate axes |
| React/Three integration | **@react-three/fiber** and optionally **@react-three/drei** | Declarative Three.js scene inside React |
| Charts | **uPlot** for efficient time-series plots, or Recharts for a simpler first implementation | Live graphs and historical session visualization |
| State | React state initially; Zustand if shared application state becomes complex | UI state, device status, settings, active test |
| Live transport | Browser native `WebSocket` API | Receive telemetry and send commands |
| Icons | Lucide React | Interface icons |
| Export | Browser `Blob` and File APIs | Download CSV and JSON without a backend |
| Local session storage | In-memory state initially; IndexedDB in a later version | Store larger recordings in the browser |

Keep dependencies limited. The frontend must be small enough to serve from the ESP32's flash.

### 8.2 Suggested frontend structure

```text
web/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   └── globals.css
│   ├── components/
│   │   ├── layout/
│   │   ├── cards/
│   │   ├── charts/
│   │   ├── status/
│   │   └── controls/
│   ├── features/
│   │   ├── dashboard/
│   │   ├── orientation/
│   │   ├── telemetry/
│   │   ├── calibration/
│   │   ├── tests/
│   │   └── sessions/
│   ├── lib/
│   │   ├── websocket.ts
│   │   ├── protocol.ts
│   │   ├── csv-export.ts
│   │   └── units.ts
│   ├── hooks/
│   │   ├── useDeviceConnection.ts
│   │   └── useTelemetry.ts
│   └── types/
│       ├── telemetry.ts
│       ├── device.ts
│       └── tests.ts
└── README.md
```

### 8.3 Main screens

#### A. Dashboard

The main screen should provide an at-a-glance overview:

- Device connection state.
- Sensor connection and health state.
- Current sampling rate.
- Current acceleration values (X/Y/Z).
- Current angular velocity values (X/Y/Z).
- Roll, pitch, and yaw values.
- Current calibration state.
- Active warnings, including yaw drift limitations.

#### B. 3D orientation viewer

This is the main visual feature.

It should include:

- A 3D representation of an IMU breakout board or a simple clearly labelled sensor block.
- X, Y, and Z axes with distinct labels.
- A world reference frame and a sensor/body reference frame.
- Smooth quaternion-driven rotation.
- A reset-reference button.
- Optional grid and orientation guides.
- A visible indication of the sensor's current mounting/axis convention.
- A toggle to show or hide the acceleration vector.

Use quaternion rotation rather than repeatedly applying Euler-angle rotations. Euler angles are useful for labels, but can suffer from gimbal-lock-related interpretation problems. Normalize incoming quaternions before using them in Three.js.

The 3D renderer should interpolate between recent orientation samples for visual smoothness, but it must not fabricate additional sensor data or modify recorded measurements.

#### C. Live telemetry

Display time-series charts for:

- Acceleration X, Y, and Z in g (and optionally m/s²).
- Angular velocity X, Y, and Z in °/s.
- Roll, pitch, and yaw in degrees.
- Optional temperature.

Provide controls for visible time window, pause/resume display, and clearing the current chart window. Pausing the display should not necessarily stop firmware sampling.

#### D. Calibration

Provide guided workflows with clear instructions and progress feedback:

- Gyroscope stationary bias calibration.
- Accelerometer six-position calibration.
- View current calibration offsets and scale factors.
- Reset calibration to defaults.
- Save or restore the latest calibration configuration where appropriate.

The UI should show why calibration was rejected, such as excessive motion during a stationary calibration.

#### E. Testing laboratory

A dedicated section for running structured tests. Details are described in Section 9.

#### F. Sessions

- Start and stop data recording.
- Display elapsed time and sample count.
- Show whether messages were missed during the recording.
- Replay a recorded session in charts and the 3D viewer.
- Export CSV and JSON.
- Give each session a date/time label and optional user-provided description.

The first release should store sessions in browser memory. IndexedDB can be introduced when persistence across page reloads and larger recordings are required.

### 8.4 Visual design direction

Use a clean engineering-dashboard style rather than a generic consumer fitness interface.

Suggested visual characteristics:

- Dark theme as the default, with a neutral light theme optional.
- High-contrast numeric values and clear axis labels.
- Restrained accent colors for X/Y/Z axes, warnings, and connection status.
- A large central 3D viewport.
- Compact telemetry cards and charts around the viewport.
- Responsive layout for desktop, tablet, and mobile.
- Clear units on every graph and measurement.
- Avoid decorative animations that obscure real measurement behavior.

---

## 9. Testing and diagnostic capabilities

The testing area is what differentiates IMU Lab from a basic sensor dashboard. Each test should have a repeatable procedure and a structured result.

### 9.1 Stationary noise and stability test

**Purpose:** Evaluate how much the sensor output fluctuates while the module is not moving.

Procedure:

1. Place the sensor on a stable, vibration-free surface.
2. Wait for the sensor to settle.
3. Record measurements for a configurable duration, such as 10–30 seconds.
4. Calculate mean, standard deviation, minimum, maximum, and peak-to-peak range for each axis.
5. Display the results and the measurement conditions.

Useful results:

- Gyroscope bias and noise per axis.
- Accelerometer mean and noise per axis.
- Variation in estimated roll and pitch.
- Whether the sensor moved during the test.

The result should be descriptive. Do not declare a sensor defective unless the user has configured justified limits for the exact module and test conditions.

### 9.2 Gyroscope bias test

**Purpose:** Measure the gyro output while the sensor is stationary.

Procedure:

1. Place the sensor still.
2. Capture a defined number of samples.
3. Calculate mean bias and standard deviation for X/Y/Z.
4. Offer to use the measured mean as the gyro offset.
5. Repeat the test to observe stability.

### 9.3 Accelerometer six-position test

**Purpose:** Evaluate accelerometer offset and scale behavior against the expected gravity magnitude.

Procedure:

1. Guide the user through +X, -X, +Y, -Y, +Z, and -Z orientations.
2. Wait for stable readings at each position.
3. Record the mean vector for each position.
4. Estimate per-axis offset and scale correction for a basic six-face calibration.
5. Show before/after values and residual error.

This test requires the user to orient the board carefully. A printed or on-screen diagram of the six orientations will improve usability.

### 9.4 Axis response and rotation test

**Purpose:** Check whether the expected sensor axis responds when the board is rotated around a known axis.

Procedure:

1. Select an axis to test.
2. Ask the user to rotate the board around that axis.
3. Plot angular velocity for all three axes.
4. Identify the dominant axis and show cross-axis response.
5. Record the result for later comparison.

Without a calibrated turntable or reference instrument, this is a qualitative bench test rather than a precision accuracy test.

### 9.5 Vibration and frequency analysis (advanced)

**Purpose:** Inspect periodic vibration and dominant frequency components.

Procedure:

1. Capture a sufficiently long, evenly sampled accelerometer data segment.
2. Select one axis or the acceleration magnitude.
3. Apply a window function before the FFT.
4. Calculate and display the frequency spectrum.
5. Identify dominant frequency peaks and their magnitudes.

A JavaScript FFT library can perform this analysis in the browser for modest sample windows. Keep the original time-domain data available. The displayed frequency resolution depends on sample rate and window length.

### 9.6 Communication and sampling test

**Purpose:** Evaluate the data pipeline rather than the physical sensor accuracy.

Track:

- Expected and measured sensor sample rate.
- WebSocket message rate.
- Missing sequence numbers.
- I2C read errors.
- Reconnection count.
- Approximate end-to-end latency if a suitable timestamp/round-trip method is implemented.

Do not confuse a dropped WebSocket message with a failed sensor sample. Track firmware sampling counters and network sequence numbers separately.

### 9.7 Test report

A test result should include:

- Test name and software version.
- Date/time on the browser, if available.
- Sensor configuration and measurement ranges.
- Sampling rate and test duration.
- Calibration state.
- Summary statistics.
- Warnings and errors.
- Pass/warn/fail only when comparison thresholds have been configured.
- Raw data export reference or included data file.

---

## 10. Data recording and export

### 10.1 Recording model

The browser should be able to record telemetry messages into a session. A session can contain:

- Session metadata.
- Firmware and protocol versions.
- Sensor configuration.
- Calibration parameters.
- Timestamps and sequence numbers.
- Raw or calibrated acceleration and gyroscope values.
- Orientation quaternion and Euler angles.
- Status and warning events.

### 10.2 Export formats

**CSV:** Convenient for spreadsheets and external analysis. Prefer one row per sample, with separate columns for timestamp, sequence, acceleration, gyroscope, temperature, quaternion, and Euler angles.

**JSON:** Better for preserving nested metadata, configuration, test results, and event records.

### 10.3 Future persistence

Use IndexedDB if users need sessions to survive browser reloads or want to keep multiple recordings. Avoid writing high-frequency samples to ESP32 SPIFFS in the first version. The ESP32 flash filesystem is best used for static application assets and small configuration files, not continuous measurement logging.

---

## 11. Reliability, errors, and user feedback

The device and UI should handle failures explicitly.

| Condition | Firmware behavior | Frontend behavior |
|---|---|---|
| MPU6050 not detected | Report sensor initialization failure; do not publish valid telemetry | Show sensor error and wiring/I2C troubleshooting guidance |
| I2C read failure | Increment error counter; attempt recovery where safe | Show warning and sensor health status |
| WebSocket disconnect | Continue sampling; accept reconnection | Show disconnected state and reconnect automatically with backoff |
| Missing sequence numbers | Keep sampling; report counters | Mark dropped network messages and avoid silently hiding gaps |
| Invalid quaternion | Reject or flag invalid orientation output | Freeze last valid model orientation and show warning |
| Calibration interrupted | Keep previous valid calibration | Explain that calibration was not applied |
| Browser tab hidden or suspended | Continue device operation | On return, reconnect and show any data gap |
| Wi-Fi unavailable | Continue local sampling | Show connection status when the page is reachable again |

A connection indicator should distinguish at least:

- ESP32 reachable.
- WebSocket connected.
- MPU6050 detected.
- Telemetry arriving.
- Calibration available/applied.

---

## 12. Performance targets for the first version

These are engineering targets for the prototype, not guaranteed performance specifications.

| Metric | Initial target |
|---|---:|
| Internal IMU sampling | 100 samples/s |
| Orientation estimation | 100 updates/s |
| WebSocket telemetry | 25–50 messages/s |
| 3D rendering | Browser display refresh rate, ideally 30–60 FPS |
| Initial dashboard load | A few seconds on a typical local Wi-Fi connection |
| Recording | At least several minutes in browser memory; test and document actual limits |
| Reconnection | Automatic after temporary Wi-Fi/WebSocket interruption |

The 3D renderer does not need to receive a new network packet for every rendered frame. It can interpolate between the most recent valid orientation samples.

Measure performance on the actual ESP32 board. Monitor free heap, largest free block, WebSocket client count, HTTP response behavior, task stack high-water marks, and sensor timing jitter during development.

---

## 13. Security and safe operation

The first version is intended for a trusted local test environment, but basic security practices still matter.

- Use a configurable WPA2 password for the ESP32 access point rather than an open network.
- Do not expose the device to the public internet.
- Validate HTTP and WebSocket commands.
- Do not provide arbitrary memory, register, or firmware-write commands through the browser.
- Avoid storing Wi-Fi passwords in frontend source files or telemetry messages.
- Keep configuration changes limited to known, validated settings.
- Consider a simple setup/reset procedure if Wi-Fi credentials are stored persistently.
- Use appropriate low-voltage wiring and verify the breakout board's power and logic-level requirements.

This project is not intended for aircraft control, vehicle safety systems, medical devices, industrial safety interlocks, or any application where an incorrect orientation estimate could cause injury or damage.

---

## 14. Development roadmap

Build the project in small, testable increments. Do not start by implementing all dashboard modules at once.

### Phase 1 — Hardware bring-up

**Goal:** Confirm that the ESP32 can communicate with the MPU6050.

Tasks:
- Create an ESP-IDF project.
- Configure I2C pins and frequency.
- Run an I2C bus scan.
- Read the MPU6050 identity register.
- Configure the sensor.
- Print raw accelerometer, gyro, and temperature readings to the serial monitor.
- Confirm axis direction by moving the board by hand.

**Completion criteria:** Stable raw measurements are available over serial, with no recurring I2C errors.

### Phase 2 — Measurement conversion and timing

**Goal:** Produce consistent, timestamped measurements.

Tasks:
- Convert raw counts to g and °/s.
- Add a periodic sampling task.
- Measure actual sample intervals.
- Add sample sequence numbers and error counters.
- Verify that the selected ranges do not saturate during normal movement.

**Completion criteria:** The firmware produces correctly scaled measurements at a stable target rate.

### Phase 3 — Orientation estimation

**Goal:** Calculate a stable relative orientation estimate.

Tasks:
- Implement gyro bias calibration.
- Implement a complementary filter.
- Add quaternion output.
- Add roll, pitch, and yaw conversion for display.
- Test stationary stability and controlled hand rotation.
- Document yaw drift.

**Completion criteria:** Roll and pitch respond correctly to static tilts; the model orientation is consistent with the physical board; yaw limitation is visible and documented.

### Phase 4 — Wi-Fi and WebSocket

**Goal:** Stream telemetry locally.

Tasks:
- Configure ESP32 access-point mode.
- Start the HTTP server.
- Add the `/api/status` endpoint.
- Add the `/ws` WebSocket endpoint.
- Send versioned telemetry messages.
- Add reconnect behavior and sequence-number tracking in a basic test client.

**Completion criteria:** A laptop or phone can connect to the ESP32 and receive live telemetry without internet access.

### Phase 5 — Web dashboard and 3D model

**Goal:** Visualize real sensor movement in a browser.

Tasks:
- Create React + TypeScript + Vite frontend.
- Implement typed telemetry interfaces.
- Connect through WebSocket.
- Build the 3D sensor model with Three.js / React Three Fiber.
- Apply normalized quaternions using the agreed coordinate convention.
- Add numeric measurement cards and basic charts.
- Add connection and sensor status indicators.

**Completion criteria:** Rotating the physical sensor produces the expected response in the browser with no unexplained axis inversion.

### Phase 6 — Calibration and basic tests

**Goal:** Turn the dashboard into a practical test tool.

Tasks:
- Add stationary gyro calibration.
- Add six-position accelerometer calibration guidance.
- Add stationary noise test.
- Add gyro bias test.
- Add axis response test.
- Display test statistics and warnings.

**Completion criteria:** A user can run the procedures and receive reproducible, clearly labelled results.

### Phase 7 — Recording and export

**Goal:** Save and analyze measurement sessions.

Tasks:
- Add start/stop recording.
- Store samples and session metadata in the browser.
- Add CSV and JSON export.
- Add session replay in charts and the 3D model.

**Completion criteria:** A recorded session can be exported and reopened or analyzed without a live sensor connection.

### Phase 8 — Packaging and polish

**Goal:** Make the application self-contained on the ESP32.

Tasks:
- Build the frontend for production.
- Compress and package static assets.
- Create a SPIFFS image and flash it to the correct partition.
- Serve the application through the ESP32 HTTP server.
- Test the full process after a power cycle.
- Test on desktop and mobile browsers.
- Document wiring, flashing, setup, limitations, and troubleshooting.

**Completion criteria:** A user can power the device, connect to its Wi-Fi network, open the dashboard, and use the core features without a development computer or internet access.

---

## 15. Definition of the MVP

The MVP should be considered complete when all of the following are working:

- [ ] ESP32 detects and initializes the MPU6050 over I2C.
- [ ] Accelerometer, gyroscope, and temperature readings are available.
- [ ] Measurements are converted to documented physical units.
- [ ] Sampling runs at a stable target interval independent of Wi-Fi.
- [ ] Gyroscope bias calibration is available.
- [ ] A 6-axis orientation filter provides quaternion output.
- [ ] ESP32 starts its own protected Wi-Fi access point.
- [ ] ESP32 hosts the compiled React application.
- [ ] Browser receives telemetry over WebSocket.
- [ ] 3D model follows the physical sensor orientation.
- [ ] Dashboard displays acceleration, angular velocity, and orientation graphs/values.
- [ ] Connection and sensor errors are visible.
- [ ] User can record a session and export CSV/JSON.
- [ ] Limitations (especially yaw drift and lack of absolute position) are clearly explained.

Advanced FFT analysis, multiple sensor support, persistent Wi-Fi setup, and PDF reports are not required for the MVP.

---

## 16. Proposed repository structure

A monorepo keeps firmware and frontend in one place while preserving a clear separation.

```text
imu-lab/
├── README.md
├── LICENSE
├── .gitignore
├── docs/
│   ├── project-overview.md
│   ├── architecture.md
│   ├── hardware.md
│   ├── firmware.md
│   ├── web-app.md
│   ├── telemetry-protocol.md
│   ├── calibration.md
│   ├── test-procedures.md
│   └── troubleshooting.md
├── firmware/
│   ├── CMakeLists.txt
│   ├── partitions.csv
│   ├── sdkconfig.defaults
│   └── main/
│       └── ...
├── web/
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       └── ...
├── tools/
│   ├── build_web_assets.sh
│   ├── package_spiffs.sh
│   └── flash_all.sh
└── hardware/
    ├── wiring.md
    └── reference-images/
```

The `docs/` files can be split out of this main wiki as the implementation grows. Keep the protocol and calibration procedure documented because firmware and frontend must agree on both.

---

## 17. Initial implementation decisions

To avoid unnecessary decisions during the first development cycle, use the following defaults unless a hardware constraint requires a change:

| Decision | Initial choice |
|---|---|
| Project name | IMU Lab (working name) |
| IMU | MPU6050 |
| MCU | ESP32 development board |
| Firmware framework | ESP-IDF |
| Firmware language | C++ for application modules, ESP-IDF C APIs |
| Sensor bus | I2C at up to 400 kHz |
| Accelerometer range | ±2 g |
| Gyroscope range | ±250 °/s |
| Internal sample rate | 100 Hz |
| Orientation algorithm | Complementary filter first; Mahony/Madgwick 6-axis filter as a later refinement |
| Orientation representation | Normalized quaternion; Euler angles for display |
| Network mode | ESP32 Wi-Fi access point first |
| Static web server | ESP-IDF HTTP Server |
| Real-time transport | WebSocket |
| Frontend | React + TypeScript + Vite |
| 3D | Three.js via React Three Fiber |
| Charts | uPlot |
| Styling | Tailwind CSS |
| Flash filesystem | SPIFFS for static assets, not high-rate logs |
| Session storage | Browser memory first; IndexedDB later |
| Export | CSV and JSON |

---

## 18. First development tasks

The most efficient starting sequence is:

1. Create the repository and initialize an ESP-IDF project.
2. Connect the MPU6050 to the ESP32 using 3.3 V, GND, SDA, and SCL.
3. Run an I2C scan and confirm the device address.
4. Read raw accelerometer and gyroscope values and print them over serial.
5. Convert the readings to g and °/s.
6. Add a fixed-rate sampling task and timestamp every sample.
7. Implement gyro bias calibration and a first complementary orientation filter.
8. Only after the measurements are stable, start the Wi-Fi server and frontend.

**Do not begin with the 3D interface.** First prove that the hardware readings, units, axes, sample timing, and orientation estimate are correct. Otherwise, it will be difficult to know whether a visual problem comes from the sensor, the filter, the coordinate convention, the network, or the renderer.

---

## 19. Reference documentation

Use the official or primary documentation below when implementing each layer. Verify the documentation version against the ESP-IDF version installed on the development machine.

### MPU6050

- [MPU-6000 / MPU-6050 Product Specification (InvenSense)](https://cdn.sparkfun.com/assets/a/4/6/8/e/MPU_6050.pdf) — register map, electrical specifications, sensor ranges, I2C behavior, filters, and FIFO.
- [SparkFun MPU-6050 breakout documentation](https://www.sparkfun.com/sparkfun-triple-axis-accelerometer-and-gyro-breakout-mpu-6050.html) — useful breakout-board reference and example resources. Check the schematic of the exact module being used.

### ESP32 and ESP-IDF

- [ESP-IDF Programming Guide](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/) — main framework documentation.
- [ESP-IDF I2C master driver](https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/peripherals/i2c.html) — I2C controller setup and transactions.
- [ESP-IDF HTTP Server](https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/protocols/esp_http_server.html) — HTTP endpoints and built-in WebSocket support.
- [ESP-IDF SPIFFS filesystem](https://docs.espressif.com/projects/esp-idf/en/latest/esp32/api-reference/storage/spiffs.html) — flash filesystem and limitations.

### Frontend and visualization

- [React documentation](https://react.dev/learn) — components, state, and UI development.
- [Vite documentation](https://vite.dev/guide/) — frontend tooling and production builds.
- [Vite static deployment](https://vite.dev/guide/static-deploy) — static output suitable for hosting from an embedded web server.
- [Three.js documentation](https://threejs.org/docs/) — 3D rendering API.
- [Three.js Quaternion](https://threejs.org/docs/pages/Quaternion.html) — quaternion representation and ordering.
- [Three.js Object3D](https://threejs.org/docs/pages/Object3D.html) — object transforms and orientation.

---

## 20. Final project vision

The final result should feel like a compact engineering instrument: power it, connect to its Wi-Fi network, open the dashboard, move the sensor, and immediately inspect its motion and measurements. From there, a user should be able to calibrate the sensor, run structured tests, record a session, and export data for additional analysis.

The strongest version of IMU Lab will not be the one with the most visual effects. It will be the one where the measurements are trustworthy, timing and units are explicit, calibration is repeatable, limitations are visible, and the 3D visualization accurately reflects the orientation estimate.
