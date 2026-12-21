#pragma once

#include "sensor_types.h"

#include "driver/i2c_master.h"
#include "esp_err.h"

namespace imu_lab {

class Mpu6050 {
public:
    Mpu6050();
    ~Mpu6050();

    esp_err_t init(uint8_t address, int sda_pin, int scl_pin, uint32_t frequency_hz,
                   AccelerometerRange accel_range, GyroscopeRange gyro_range);
    esp_err_t read(RawSample& raw);
    void set_ranges(AccelerometerRange accel_range, GyroscopeRange gyro_range);

    AccelerometerRange accel_range() const { return accel_range_; }
    GyroscopeRange gyro_range() const { return gyro_range_; }

private:
    esp_err_t write_register(uint8_t reg, uint8_t value);
    esp_err_t read_registers(uint8_t reg, uint8_t* data, size_t length);

    i2c_master_bus_handle_t bus_handle_ = nullptr;
    i2c_master_dev_handle_t dev_handle_ = nullptr;
    AccelerometerRange accel_range_ = AccelerometerRange::G2;
    GyroscopeRange gyro_range_ = GyroscopeRange::DPS250;
};

}  // namespace imu_lab
