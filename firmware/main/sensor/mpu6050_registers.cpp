#include "mpu6050_registers.h"

namespace imu_lab {

uint16_t decode_be_u16(const uint8_t* data) {
    if (data == nullptr) {
        return 0;
    }
    return static_cast<uint16_t>((static_cast<uint16_t>(data[0]) << 8) | data[1]);
}

int16_t decode_be_i16(const uint8_t* data) {
    return static_cast<int16_t>(decode_be_u16(data));
}

}  // namespace imu_lab
