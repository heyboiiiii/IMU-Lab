#pragma once

#include "processing/calibration.h"

#include "esp_err.h"

namespace imu_lab {

esp_err_t load_calibration(CalibrationData& calibration);
esp_err_t save_calibration(const CalibrationData& calibration);
esp_err_t reset_calibration();

}
