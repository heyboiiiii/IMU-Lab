#pragma once

#include <cstdint>

namespace imu_lab {

struct Vec3 {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;
};

enum class AccelerometerRange : uint8_t {
    G2,
    G4,
    G8,
    G16,
};

enum class GyroscopeRange : uint8_t {
    DPS250,
    DPS500,
    DPS1000,
    DPS2000,
};

struct RawSample {
    int16_t accel_x = 0;
    int16_t accel_y = 0;
    int16_t accel_z = 0;
    int16_t temperature = 0;
    int16_t gyro_x = 0;
    int16_t gyro_y = 0;
    int16_t gyro_z = 0;
};

struct SensorSample {
    uint64_t timestamp_us = 0;
    uint32_t sequence = 0;
    float dt_s = 0.0f;
    Vec3 accel_g;
    Vec3 gyro_dps;
    float temperature_c = 0.0f;
};

}  // namespace imu_lab
