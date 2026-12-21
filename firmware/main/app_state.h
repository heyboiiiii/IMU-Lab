#pragma once

#include "processing/processing_math.h"
#include "processing/calibration.h"
#include "sensor/sensor_types.h"

#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"

namespace imu_lab {

struct SensorDiagnostics {
    bool sensor_ok = false;
    bool calibrated = false;
    uint32_t i2c_error_count = 0;
    uint32_t missed_deadline_count = 0;
    uint32_t sequence = 0;
    uint32_t measured_sample_rate_hz = 0;
    uint64_t last_valid_timestamp_us = 0;
};

struct ProcessedTelemetry {
    SensorSample sample;
    Quaternion quaternion{1.0f, 0.0f, 0.0f, 0.0f};
    EulerAngles euler;
};

class AppState {
public:
    AppState();
    ~AppState();

    void update_sample(const SensorSample& sample, const Quaternion& q);
    bool get_telemetry(ProcessedTelemetry& telemetry);
    void set_sensor_status(bool ok);
    void set_calibrated(bool calibrated);
    void increment_i2c_errors();
    void increment_missed_deadlines();
    SensorDiagnostics get_diagnostics();
    void set_websocket_clients(uint32_t count);
    uint32_t websocket_clients() const;
    void start_gyro_calibration(uint32_t target_samples);
    void cancel_gyro_calibration();
    void add_gyro_calibration_sample(const Vec3& gyro_dps);
    CalibrationStatus gyro_calibration_status();
    uint32_t gyro_calibration_count();
    uint32_t gyro_calibration_target();
    CalibrationData gyro_calibration_result();
    void reset_orientation();
    bool consume_orientation_reset();
    void reset_calibration();
    bool consume_calibration_reset();

private:
    mutable SemaphoreHandle_t mutex_;
    ProcessedTelemetry telemetry_;
    SensorDiagnostics diagnostics_;
    uint32_t websocket_client_count_ = 0;
    GyroCalibration gyro_calibration_;
    bool orientation_reset_requested_ = false;
    bool calibration_reset_requested_ = false;
};

AppState& app_state();

void start_sensor_task();

}  // namespace imu_lab
