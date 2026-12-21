#include "calibration_store.h"

#include "nvs_flash.h"
#include "nvs.h"

namespace imu_lab {

esp_err_t load_calibration(CalibrationData& calibration) {
    nvs_handle_t handle;
    esp_err_t err = nvs_open("imu-cal", NVS_READONLY, &handle);
    if (err != ESP_OK) {
        return err;
    }
    size_t length = sizeof(calibration);
    err = nvs_get_blob(handle, "gyro", &calibration, &length);
    nvs_close(handle);
    return err;
}

esp_err_t save_calibration(const CalibrationData& calibration) {
    nvs_handle_t handle;
    esp_err_t err = nvs_open("imu-cal", NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        return err;
    }
    err = nvs_set_blob(handle, "gyro", &calibration, sizeof(calibration));
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    nvs_close(handle);
    return err;
}

esp_err_t reset_calibration() {
    nvs_handle_t handle;
    esp_err_t err = nvs_open("imu-cal", NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        return err;
    }
    err = nvs_erase_key(handle, "gyro");
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    nvs_close(handle);
    return err;
}

}
