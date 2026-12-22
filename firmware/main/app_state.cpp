#include "app_state.h"

namespace imu_lab {

AppState::AppState()
    : mutex_(xSemaphoreCreateMutex()) {}

AppState::~AppState() {
    if (mutex_) {
        vSemaphoreDelete(mutex_);
    }
}

void AppState::update_sample(const SensorSample& sample, const Quaternion& q) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) != pdTRUE) {
        return;
    }
    telemetry_.sample = sample;
    telemetry_.quaternion = is_valid_quaternion(q) ? normalize_quaternion(q) : Quaternion{};
    telemetry_.euler = quaternion_to_euler_deg(telemetry_.quaternion);
    diagnostics_.sequence = sample.sequence;
    diagnostics_.last_valid_timestamp_us = sample.timestamp_us;
    xSemaphoreGive(mutex_);
}

bool AppState::get_telemetry(ProcessedTelemetry& telemetry) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) != pdTRUE) {
        return false;
    }
    telemetry = telemetry_;
    xSemaphoreGive(mutex_);
    return true;
}

void AppState::set_sensor_status(bool ok) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        diagnostics_.sensor_ok = ok;
        xSemaphoreGive(mutex_);
    }
}

void AppState::set_calibrated(bool calibrated) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        diagnostics_.calibrated = calibrated;
        xSemaphoreGive(mutex_);
    }
}

void AppState::increment_i2c_errors() {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        ++diagnostics_.i2c_error_count;
        xSemaphoreGive(mutex_);
    }
}

void AppState::increment_missed_deadlines() {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        ++diagnostics_.missed_deadline_count;
        xSemaphoreGive(mutex_);
    }
}

SensorDiagnostics AppState::get_diagnostics() {
    SensorDiagnostics copy;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        copy = diagnostics_;
        xSemaphoreGive(mutex_);
    }
    return copy;
}

void AppState::set_websocket_clients(uint32_t count) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        websocket_client_count_ = count;
        xSemaphoreGive(mutex_);
    }
}

uint32_t AppState::websocket_clients() const {
    uint32_t count = 0;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        count = websocket_client_count_;
        xSemaphoreGive(mutex_);
    }
    return count;
}

void AppState::start_gyro_calibration(uint32_t target_samples) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        gyro_calibration_.start(target_samples);
        xSemaphoreGive(mutex_);
    }
}

void AppState::cancel_gyro_calibration() {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        gyro_calibration_.cancel();
        xSemaphoreGive(mutex_);
    }
}

void AppState::add_gyro_calibration_sample(const Vec3& gyro_dps) {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        gyro_calibration_.add_sample(gyro_dps);
        xSemaphoreGive(mutex_);
    }
}

CalibrationStatus AppState::gyro_calibration_status() {
    CalibrationStatus status = CalibrationStatus::Idle;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        status = gyro_calibration_.status();
        xSemaphoreGive(mutex_);
    }
    return status;
}

uint32_t AppState::gyro_calibration_count() {
    uint32_t count = 0;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        count = gyro_calibration_.sample_count();
        xSemaphoreGive(mutex_);
    }
    return count;
}

uint32_t AppState::gyro_calibration_target() {
    uint32_t target = 0;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        target = gyro_calibration_.target_samples();
        xSemaphoreGive(mutex_);
    }
    return target;
}

CalibrationData AppState::gyro_calibration_result() {
    CalibrationData result;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        result = gyro_calibration_.result();
        xSemaphoreGive(mutex_);
    }
    return result;
}

void AppState::reset_orientation() {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        orientation_reset_requested_ = true;
        xSemaphoreGive(mutex_);
    }
}

bool AppState::consume_orientation_reset() {
    bool reset = false;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        reset = orientation_reset_requested_;
        orientation_reset_requested_ = false;
        xSemaphoreGive(mutex_);
    }
    return reset;
}

void AppState::reset_calibration() {
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        calibration_reset_requested_ = true;
        gyro_calibration_.cancel();
        diagnostics_.calibrated = false;
        xSemaphoreGive(mutex_);
    }
}

bool AppState::consume_calibration_reset() {
    bool reset = false;
    if (xSemaphoreTake(mutex_, pdMS_TO_TICKS(5)) == pdTRUE) {
        reset = calibration_reset_requested_;
        calibration_reset_requested_ = false;
        xSemaphoreGive(mutex_);
    }
    return reset;
}

AppState& app_state() {
    static AppState state;
    return state;
}

}  // namespace imu_lab
