#include "calibration.h"

#include <cmath>

namespace imu_lab {

void GyroCalibration::start(uint32_t target_samples) {
    target_ = target_samples;
    count_ = 0;
    sum_ = {};
    sum_squares_ = {};
    mean_ = {};
    pending_ = {};
    status_ = CalibrationStatus::Running;
}

void GyroCalibration::cancel() {
    status_ = CalibrationStatus::Idle;
    count_ = 0;
    target_ = 0;
}

void GyroCalibration::add_sample(const Vec3& gyro_dps) {
    if (status_ != CalibrationStatus::Running) {
        return;
    }

    sum_.x += gyro_dps.x;
    sum_.y += gyro_dps.y;
    sum_.z += gyro_dps.z;
    sum_squares_.x += gyro_dps.x * gyro_dps.x;
    sum_squares_.y += gyro_dps.y * gyro_dps.y;
    sum_squares_.z += gyro_dps.z * gyro_dps.z;
    ++count_;

    if (count_ == target_) {
        if (target_ == 0) {
            status_ = CalibrationStatus::Rejected;
            return;
        }
        mean_.x = sum_.x / static_cast<float>(target_);
        mean_.y = sum_.y / static_cast<float>(target_);
        mean_.z = sum_.z / static_cast<float>(target_);

        const float inv_target = 1.0f / static_cast<float>(target_);
        const float stddev_x =
            std::sqrt(std::max(0.0f, sum_squares_.x * inv_target - mean_.x * mean_.x));
        const float stddev_y =
            std::sqrt(std::max(0.0f, sum_squares_.y * inv_target - mean_.y * mean_.y));
        const float stddev_z =
            std::sqrt(std::max(0.0f, sum_squares_.z * inv_target - mean_.z * mean_.z));

        const float mean_threshold = 2.0f;
        if (std::fabs(mean_.x) > mean_threshold ||
            std::fabs(mean_.y) > mean_threshold ||
            std::fabs(mean_.z) > mean_threshold ||
            std::max(std::max(std::fabs(stddev_x), std::fabs(stddev_y)),
                     std::fabs(stddev_z)) > stddev_threshold_dps_) {
            status_ = CalibrationStatus::Rejected;
            return;
        }

        pending_.schema_version = 1;
        pending_.gyro_bias_dps = mean_;
        pending_.gyro_valid = true;
        status_ = CalibrationStatus::Accepted;
    }
}

void GyroCalibration::accept(CalibrationData& calibration) {
    if (status_ == CalibrationStatus::Accepted) {
        calibration = pending_;
    }
}

}  // namespace imu_lab
