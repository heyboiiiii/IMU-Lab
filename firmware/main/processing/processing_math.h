#pragma once

#include "../sensor/sensor_types.h"

#include <cstdint>

namespace imu_lab {

float accel_counts_per_g(AccelerometerRange range);
float gyro_counts_per_dps(GyroscopeRange range);
Vec3 raw_accel_to_g(const RawSample& raw, AccelerometerRange range);
Vec3 raw_gyro_to_dps(const RawSample& raw, GyroscopeRange range);
float raw_temperature_to_c(int16_t raw);
bool is_finite_vec(const Vec3& value);

struct Quaternion {
    float w = 1.0f;
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

struct EulerAngles {
    float roll_deg = 0.0f;
    float pitch_deg = 0.0f;
    float yaw_deg = 0.0f;
};

Quaternion normalize_quaternion(const Quaternion& q);
bool is_valid_quaternion(const Quaternion& q);
Quaternion multiply_quaternions(const Quaternion& a, const Quaternion& b);
EulerAngles quaternion_to_euler_deg(const Quaternion& q);

}  // namespace imu_lab
