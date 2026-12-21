#pragma once

#include "../sensor/sensor_types.h"

#include <cstdint>

namespace imu_lab {

struct CalibrationData {
    uint32_t schema_version = 1;
    Vec3 gyro_bias_dps;
    bool gyro_valid = false;
};

enum class CalibrationStatus : uint8_t {
    Idle,
    Running,
    Accepted,
    Rejected,
};

class GyroCalibration {
public:
    void start(uint32_t target_samples);
    void cancel();
    void add_sample(const Vec3& gyro_dps);
    CalibrationStatus status() const { return status_; }
    uint32_t sample_count() const { return count_; }
    uint32_t target_samples() const { return target_; }
    CalibrationData result() const { return pending_; }
    void accept(CalibrationData& calibration);

private:
    CalibrationStatus status_ = CalibrationStatus::Idle;
    uint32_t target_ = 0;
    uint32_t count_ = 0;
    Vec3 sum_;
    Vec3 sum_squares_;
    Vec3 mean_;
    float stddev_threshold_dps_ = 1.0f;
    CalibrationData pending_;
};

}  // namespace imu_lab
