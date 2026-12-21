#include "mpu6050.h"

#include "mpu6050_registers.h"

#include "esp_log.h"

namespace imu_lab {

namespace {
constexpr char kTag[] = "mpu6050";

uint8_t accel_config_bits(AccelerometerRange range) {
    switch (range) {
        case AccelerometerRange::G2: return 0x00;
        case AccelerometerRange::G4: return 0x08;
        case AccelerometerRange::G8: return 0x10;
        case AccelerometerRange::G16: return 0x18;
    }
    return 0x00;
}

uint8_t gyro_config_bits(GyroscopeRange range) {
    switch (range) {
        case GyroscopeRange::DPS250: return 0x00;
        case GyroscopeRange::DPS500: return 0x08;
        case GyroscopeRange::DPS1000: return 0x10;
        case GyroscopeRange::DPS2000: return 0x18;
    }
    return 0x00;
}
}

Mpu6050::Mpu6050() = default;

Mpu6050::~Mpu6050() {
    if (dev_handle_ != nullptr) {
        i2c_master_bus_rm_device(dev_handle_);
    }
    if (bus_handle_ != nullptr) {
        i2c_del_master_bus(bus_handle_);
    }
}

esp_err_t Mpu6050::init(uint8_t address, int sda_pin, int scl_pin, uint32_t frequency_hz,
                        AccelerometerRange accel_range, GyroscopeRange gyro_range) {
    i2c_master_bus_config_t bus_config = {};
    bus_config.i2c_port = I2C_NUM_0;
    bus_config.sda_io_num = static_cast<gpio_num_t>(sda_pin);
    bus_config.scl_io_num = static_cast<gpio_num_t>(scl_pin);
    bus_config.clk_source = I2C_CLK_SRC_DEFAULT;
    bus_config.glitch_ignore_cnt = 7;
    bus_config.trans_queue_depth = 0;
    bus_config.flags.enable_internal_pullup = false;

    esp_err_t err = i2c_new_master_bus(&bus_config, &bus_handle_);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "I2C bus init failed: %s", esp_err_to_name(err));
        return err;
    }

    const uint8_t first_address = address == 0x70 ? 0x70 : 0x68;
    const uint8_t candidate_addresses[] = {
        first_address,
        static_cast<uint8_t>(first_address == 0x68 ? 0x70 : 0x68),
    };
    esp_err_t identity_err = ESP_ERR_NOT_FOUND;
    bool found_sensor = false;

    for (uint8_t i = 0; i < 2; ++i) {
        i2c_device_config_t dev_config = {};
        dev_config.dev_addr_length = I2C_ADDR_BIT_LEN_7;
        dev_config.device_address = candidate_addresses[i];
        dev_config.scl_speed_hz = frequency_hz;

        err = i2c_master_bus_add_device(bus_handle_, &dev_config, &dev_handle_);
        if (err != ESP_OK) {
            ESP_LOGE(kTag, "I2C device setup failed at 0x%02X: %s",
                     candidate_addresses[i], esp_err_to_name(err));
            return err;
        }

        uint8_t who_am_i = 0;
        identity_err = read_registers(static_cast<uint8_t>(MpuRegister::WhoAmI), &who_am_i, 1);
        if (identity_err == ESP_OK && (who_am_i == 0x68 || who_am_i == 0x70)) {
            found_sensor = true;
            ESP_LOGI(kTag, "Recognized WHO_AM_I=0x%02X at I2C address 0x%02X",
                     who_am_i, candidate_addresses[i]);
            break;
        }

        if (identity_err == ESP_OK) {
            ESP_LOGW(kTag, "Unexpected WHO_AM_I=0x%02X at I2C address 0x%02X",
                     who_am_i, candidate_addresses[i]);
            identity_err = ESP_ERR_NOT_FOUND;
        } else {
            ESP_LOGW(kTag, "Cannot read WHO_AM_I at I2C address 0x%02X: %s",
                     candidate_addresses[i], esp_err_to_name(identity_err));
        }

        i2c_master_bus_rm_device(dev_handle_);
        dev_handle_ = nullptr;
    }

    if (!found_sensor) {
        ESP_LOGE(kTag, "MPU6050 not found at configured or fallback I2C addresses");
        return identity_err;
    }

    err = write_register(static_cast<uint8_t>(MpuRegister::PwrMgmt1), 0x01);
    if (err != ESP_OK) return err;
    err = write_register(static_cast<uint8_t>(MpuRegister::SmplrtDiv), 9);
    if (err != ESP_OK) return err;
    err = write_register(static_cast<uint8_t>(MpuRegister::Config), 0x03);
    if (err != ESP_OK) return err;
    err = write_register(static_cast<uint8_t>(MpuRegister::GyroConfig), gyro_config_bits(gyro_range));
    if (err != ESP_OK) return err;
    err = write_register(static_cast<uint8_t>(MpuRegister::AccelConfig), accel_config_bits(accel_range));
    if (err != ESP_OK) return err;

    accel_range_ = accel_range;
    gyro_range_ = gyro_range;
    return ESP_OK;
}

void Mpu6050::set_ranges(AccelerometerRange accel_range, GyroscopeRange gyro_range) {
    accel_range_ = accel_range;
    gyro_range_ = gyro_range;
}

esp_err_t Mpu6050::write_register(uint8_t reg, uint8_t value) {
    uint8_t data[2] = {reg, value};
    return i2c_master_transmit(dev_handle_, data, sizeof(data), 100);
}

esp_err_t Mpu6050::read_registers(uint8_t reg, uint8_t* data, size_t length) {
    return i2c_master_transmit_receive(dev_handle_, &reg, 1, data, length, 100);
}

esp_err_t Mpu6050::read(RawSample& raw) {
    uint8_t data[14] = {};
    esp_err_t err = read_registers(static_cast<uint8_t>(MpuRegister::AccelXOutH), data, sizeof(data));
    if (err != ESP_OK) {
        return err;
    }

    raw.accel_x = decode_be_i16(&data[0]);
    raw.accel_y = decode_be_i16(&data[2]);
    raw.accel_z = decode_be_i16(&data[4]);
    raw.temperature = decode_be_i16(&data[6]);
    raw.gyro_x = decode_be_i16(&data[8]);
    raw.gyro_y = decode_be_i16(&data[10]);
    raw.gyro_z = decode_be_i16(&data[12]);
    return ESP_OK;
}

}  // namespace imu_lab
