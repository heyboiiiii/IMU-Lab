#include "app_state.h"
#include "app_config.h"
#include "mpu6050.h"
#include "processing/processing_math.h"
#include "processing/orientation_filter.h"
#include "processing/calibration.h"
#include "storage/calibration_store.h"

#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace imu_lab {

namespace {
constexpr char kTag[] = "sensor_task";

void sensor_task(void*) {
    Mpu6050 sensor;
    esp_err_t err = sensor.init(kMpu6050Address,
                                kI2cSdaPin,
                                kI2cSclPin,
                                kI2cFrequencyHz,
                                AccelerometerRange::G2,
                                GyroscopeRange::DPS250);
    if (err != ESP_OK) {
        app_state().set_sensor_status(false);
        ESP_LOGE(kTag, "MPU6050 initialization failed");
        vTaskDelete(nullptr);
        return;
    }

    app_state().set_sensor_status(true);

    CalibrationData calibration;
    calibration.gyro_valid = false;
    bool calibration_saved = false;
    if (load_calibration(calibration) != ESP_OK) {
        calibration = {};
    }
    if (calibration.gyro_valid) {
        app_state().set_calibrated(true);
    }
    ComplementaryOrientationFilter filter;

    const TickType_t period = pdMS_TO_TICKS(1000 / kSensorSampleRateHz);
    TickType_t last_wake = xTaskGetTickCount();
    uint32_t sequence = 0;
    uint64_t previous_timestamp_us = esp_timer_get_time();
    uint32_t valid_samples_window = 0;
    uint64_t rate_window_start_us = previous_timestamp_us;

    for (;;) {
        vTaskDelayUntil(&last_wake, period);

        const uint64_t now_us = esp_timer_get_time();
        if (now_us - previous_timestamp_us > 25000) {
            app_state().increment_missed_deadlines();
        }

        RawSample raw;
        err = sensor.read(raw);
        if (err != ESP_OK) {
            app_state().increment_i2c_errors();
            app_state().set_sensor_status(false);
            previous_timestamp_us = now_us;
            continue;
        }

        //Show raw data for debugging every one second
        if (now_us - rate_window_start_us >= 1000000) {
            ESP_LOGI(kTag, "Raw Accel: x=%d y=%d z=%d", raw.accel_x, raw.accel_y, raw.accel_z);
            ESP_LOGI(kTag, "Raw Gyro: x=%d y=%d z=%d", raw.gyro_x, raw.gyro_y, raw.gyro_z);
            ESP_LOGI(kTag, "Raw Temp: %d", raw.temperature);
            rate_window_start_us = now_us;
        }

        app_state().set_sensor_status(true);
        Vec3 accel = raw_accel_to_g(raw, sensor.accel_range());
        Vec3 gyro = raw_gyro_to_dps(raw, sensor.gyro_range());

        if (app_state().gyro_calibration_status() == CalibrationStatus::Running) {
            app_state().add_gyro_calibration_sample(gyro);
        }

        if (app_state().gyro_calibration_status() == CalibrationStatus::Accepted) {
            const CalibrationData accepted = app_state().gyro_calibration_result();
            if (accepted.gyro_valid) {
                calibration = accepted;
                app_state().set_calibrated(true);
                if (!calibration_saved) {
                    save_calibration(calibration);
                    calibration_saved = true;
                }
            }
        }

        if (calibration.gyro_valid) {
            gyro.x -= calibration.gyro_bias_dps.x;
            gyro.y -= calibration.gyro_bias_dps.y;
            gyro.z -= calibration.gyro_bias_dps.z;
        }

        const float dt = static_cast<float>(now_us - previous_timestamp_us) / 1000000.0f;
        previous_timestamp_us = now_us;
        ++sequence;

        if (app_state().consume_orientation_reset()) {
            filter.reset();
        }
        if (app_state().consume_calibration_reset()) {
            calibration = {};
            calibration_saved = false;
            app_state().set_calibrated(false);
            reset_calibration();
        }
        filter.update(accel, gyro, dt);

        SensorSample sample;
        sample.timestamp_us = now_us;
        sample.sequence = sequence;
        sample.dt_s = dt;
        sample.accel_g = accel;
        sample.gyro_dps = gyro;
        sample.temperature_c = raw_temperature_to_c(raw.temperature);

        app_state().update_sample(sample, filter.quaternion());

        ++valid_samples_window;
        const uint64_t elapsed_us = now_us - rate_window_start_us;
        if (elapsed_us >= 1000000) {
            SensorDiagnostics diagnostics = app_state().get_diagnostics();
            valid_samples_window = 0;
            rate_window_start_us = now_us;
            (void)diagnostics;
        }
    }
}
}

void start_sensor_task() {
    xTaskCreate(sensor_task,
                "sensor_task",
                4096,
                nullptr,
                5,
                nullptr);
}

}  // namespace imu_lab
