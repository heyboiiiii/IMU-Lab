#include "app_state.h"
#include "network/http_server.h"
#include "network/wifi_manager.h"
#include "network/websocket.h"
#include "storage/filesystem.h"

#include "nvs_flash.h"

extern "C" void app_main() {
    esp_err_t nvs_result = nvs_flash_init();
    if (nvs_result == ESP_ERR_NVS_NO_FREE_PAGES ||
        nvs_result == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        nvs_flash_erase();
        nvs_flash_init();
    }

    imu_lab::mount_filesystem();
    imu_lab::start_wifi_access_point();
    imu_lab::start_websocket_task();
    imu_lab::start_http_server();
    imu_lab::start_sensor_task();
}
