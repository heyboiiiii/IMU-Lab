#include "orientation_filter.h"

#include <cmath>

namespace imu_lab {

void ComplementaryOrientationFilter::reset() {
    quaternion_ = {1.0f, 0.0f, 0.0f, 0.0f};
}

void ComplementaryOrientationFilter::update(const Vec3& accel_g, const Vec3& gyro_dps, float dt_s) {
    if (!std::isfinite(dt_s) || dt_s <= 0.0f || dt_s > 1.0f ||
        !is_finite_vec(accel_g) || !is_finite_vec(gyro_dps)) {
        return;
    }

    constexpr float kRadPerDeg = 0.017453292519943295769f;
    const float gx = gyro_dps.x * kRadPerDeg;
    const float gy = gyro_dps.y * kRadPerDeg;
    const float gz = gyro_dps.z * kRadPerDeg;

    float ax = accel_g.x;
    float ay = accel_g.y;
    float az = accel_g.z;
    const float accel_norm = std::sqrt(ax * ax + ay * ay + az * az);
    if (!std::isfinite(accel_norm) || accel_norm < 0.75f || accel_norm > 1.25f) {
        ax = 0.0f;
        ay = 0.0f;
        az = 0.0f;
    } else {
        ax /= accel_norm;
        ay /= accel_norm;
        az /= accel_norm;
    }

    const float roll = std::atan2(ay, az);
    const float pitch = std::atan2(-ax, std::sqrt(ay * ay + az * az));
    const float cr = std::cos(roll * 0.5f);
    const float sr = std::sin(roll * 0.5f);
    const float cp = std::cos(pitch * 0.5f);
    const float sp = std::sin(pitch * 0.5f);
    const Quaternion accel_q = normalize_quaternion({
        cr * cp,
        sr * cp,
        cr * sp,
        -sr * sp,
    });

    const float half_dt = 0.5f * dt_s;
    const Quaternion gyro_delta = normalize_quaternion({
        1.0f,
        gx * half_dt,
        gy * half_dt,
        gz * half_dt,
    });
    Quaternion gyro_integrated = multiply_quaternions(quaternion_, gyro_delta);

    if (accel_norm >= 0.75f && accel_norm <= 1.25f) {
        const float correction = beta_;
        Quaternion correction_delta = multiply_quaternions(accel_q,
                                                           normalize_quaternion({
                                                               gyro_integrated.w,
                                                               -gyro_integrated.x,
                                                               -gyro_integrated.y,
                                                               -gyro_integrated.z,
                                                           }));
        correction_delta = normalize_quaternion({
            1.0f - correction,
            correction_delta.x * correction,
            correction_delta.y * correction,
            correction_delta.z * correction,
        });
        gyro_integrated = multiply_quaternions(correction_delta, gyro_integrated);
    }

    quaternion_ = is_valid_quaternion(gyro_integrated)
        ? normalize_quaternion(gyro_integrated)
        : Quaternion{};
}

}  // namespace imu_lab
