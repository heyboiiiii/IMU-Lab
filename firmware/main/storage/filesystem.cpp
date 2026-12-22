#include "filesystem.h"

#include "esp_log.h"
#include "esp_spiffs.h"
#include "esp_err.h"

namespace imu_lab {

namespace {
constexpr char kTag[] = "filesystem";
}

esp_err_t mount_filesystem() {
    esp_vfs_spiffs_conf_t config = {};
    config.base_path = "/spiffs";
    config.partition_label = "storage";
    config.max_files = 8;
    config.format_if_mount_failed = false;

    esp_err_t err = esp_vfs_spiffs_register(&config);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "SPIFFS mount failed: %s", esp_err_to_name(err));
        return err;
    }

    size_t total = 0;
    size_t used = 0;
    err = esp_spiffs_info("storage", &total, &used);
    if (err == ESP_OK) {
        ESP_LOGI(kTag, "SPIFFS mounted: %u/%u bytes used",
                 static_cast<unsigned>(used),
                 static_cast<unsigned>(total));
    }
    return ESP_OK;
}

}
