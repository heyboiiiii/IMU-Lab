#pragma once

#include <cstdint>

namespace imu_lab {

enum class MpuRegister : uint8_t {
    SelfTestX = 0x0D,
    SmplrtDiv = 0x19,
    Config = 0x1A,
    GyroConfig = 0x1B,
    AccelConfig = 0x1C,
    AccelXOutH = 0x3B,
    PwrMgmt1 = 0x6B,
    WhoAmI = 0x75,
};

uint16_t decode_be_u16(const uint8_t* data);
int16_t decode_be_i16(const uint8_t* data);

}  // namespace imu_lab
