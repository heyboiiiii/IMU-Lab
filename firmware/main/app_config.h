#pragma once

#include <cstdint>

namespace imu_lab {

inline constexpr int kI2cSdaPin = 21;
inline constexpr int kI2cSclPin = 22;
inline constexpr uint32_t kI2cFrequencyHz = 400000;
inline constexpr uint8_t kMpu6050Address = 0x68;

inline constexpr uint32_t kSensorSampleRateHz = 100;
inline constexpr uint32_t kTelemetryRateHz = 40;

inline constexpr char kApSsid[] = "IMU-Lab-Device";
inline constexpr char kApPassword[] = "imulab123";

inline constexpr uint32_t kProtocolVersion = 1;

}  // namespace imu_lab
