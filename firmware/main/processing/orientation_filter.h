#pragma once

#include "../sensor/sensor_types.h"
#include "processing_math.h"

namespace imu_lab {

class ComplementaryOrientationFilter {
public:
    void reset();
    void update(const Vec3& accel_g, const Vec3& gyro_dps, float dt_s);
    const Quaternion& quaternion() const { return quaternion_; }
    EulerAngles euler() const { return quaternion_to_euler_deg(quaternion_); }

private:
    Quaternion quaternion_{1.0f, 0.0f, 0.0f, 0.0f};
    float beta_ = 0.02f;
};

}  // namespace imu_lab
