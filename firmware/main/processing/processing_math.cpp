#include "processing_math.h"

#include <cmath>

namespace imu_lab {

float accel_counts_per_g(AccelerometerRange range) {
    switch (range) {
        case AccelerometerRange::G2: return 16384.0f;
        case AccelerometerRange::G4: return 8192.0f;
        case AccelerometerRange::G8: return 4096.0f;
        case AccelerometerRange::G16: return 2048.0f;
    }
    return 16384.0f;
}

float gyro_counts_per_dps(GyroscopeRange range) {
    switch (range) {
        case GyroscopeRange::DPS250: return 131.0f;
        case GyroscopeRange::DPS500: return 65.5f;
        case GyroscopeRange::DPS1000: return 32.8f;
        case GyroscopeRange::DPS2000: return 16.4f;
    }
    return 131.0f;
}

Vec3 raw_accel_to_g(const RawSample& raw, AccelerometerRange range) {
    const float scale = accel_counts_per_g(range);
    return {
        raw.accel_x / scale,
        raw.accel_y / scale,
        raw.accel_z / scale,
    };
}

Vec3 raw_gyro_to_dps(const RawSample& raw, GyroscopeRange range) {
    const float scale = gyro_counts_per_dps(range);
    return {
        raw.gyro_x / scale,
        raw.gyro_y / scale,
        raw.gyro_z / scale,
    };
}

float raw_temperature_to_c(int16_t raw) {
    return static_cast<float>(raw) / 340.0f + 36.53f;
}

bool is_finite_vec(const Vec3& value) {
    return std::isfinite(value.x) && std::isfinite(value.y) && std::isfinite(value.z);
}

Quaternion normalize_quaternion(const Quaternion& q) {
    const float length = std::sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z);
    if (!std::isfinite(length) || length <= 1e-6f) {
        return {1.0f, 0.0f, 0.0f, 0.0f};
    }
    return {
        q.w / length,
        q.x / length,
        q.y / length,
        q.z / length,
    };
}

bool is_valid_quaternion(const Quaternion& q) {
    if (!std::isfinite(q.w) || !std::isfinite(q.x) ||
        !std::isfinite(q.y) || !std::isfinite(q.z)) {
        return false;
    }
    const float length = std::sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z);
    return std::isfinite(length) && length > 1e-6f;
}

Quaternion multiply_quaternions(const Quaternion& a, const Quaternion& b) {
    return normalize_quaternion({
        a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
        a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
        a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
        a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    });
}

EulerAngles quaternion_to_euler_deg(const Quaternion& q) {
    const Quaternion normalized = normalize_quaternion(q);

    const float sinr_cosp =
        2.0f * (normalized.w * normalized.x + normalized.y * normalized.z);
    const float cosr_cosp =
        1.0f - 2.0f * (normalized.x * normalized.x + normalized.y * normalized.y);
    const float roll = std::atan2(sinr_cosp, cosr_cosp);

    const float sinp =
        2.0f * (normalized.w * normalized.y - normalized.z * normalized.x);
    const float pitch = std::fabs(sinp) >= 1.0f
        ? std::copysign(3.14159265358979323846f / 2.0f, sinp)
        : std::asin(sinp);

    const float siny_cosp =
        2.0f * (normalized.w * normalized.z + normalized.x * normalized.y);
    const float cosy_cosp =
        1.0f - 2.0f * (normalized.y * normalized.y + normalized.z * normalized.z);
    const float yaw = std::atan2(siny_cosp, cosy_cosp);

    constexpr float kRadToDeg = 57.2957795130823208768f;
    return {roll * kRadToDeg, pitch * kRadToDeg, yaw * kRadToDeg};
}

}  // namespace imu_lab
