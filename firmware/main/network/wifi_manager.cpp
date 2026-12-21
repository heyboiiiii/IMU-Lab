#include "wifi_manager.h"

#include "app_config.h"

#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "nvs_flash.h"

#include <cstring>

namespace imu_lab {

namespace {
constexpr char kTag[] = "wifi";

void wifi_event_handler(void*, esp_event_base_t, int32_t, void*) {}
}

void start_wifi_access_point() {
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        nvs_flash_erase();
        nvs_flash_init();
    }

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    esp_netif_create_default_wifi_ap();

    wifi_init_config_t wifi_init_config = WIFI_INIT_CONFIG_DEFAULT();
    ESP_ERROR_CHECK(esp_wifi_init(&wifi_init_config));
    ESP_ERROR_CHECK(esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID, wifi_event_handler, nullptr));

    wifi_config_t ap_config = {};
    ap_config.ap.channel = 1;
    ap_config.ap.max_connection = 4;
    ap_config.ap.authmode = WIFI_AUTH_WPA2_PSK;
    ap_config.ap.beacon_interval = 100;

    snprintf(reinterpret_cast<char*>(ap_config.ap.ssid),
             sizeof(ap_config.ap.ssid),
             "%s",
             kApSsid);
    ap_config.ap.ssid_len = static_cast<uint8_t>(strlen(kApSsid));
    snprintf(reinterpret_cast<char*>(ap_config.ap.password),
             sizeof(ap_config.ap.password),
             "%s",
             kApPassword);

    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_AP));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_AP, &ap_config));
    ESP_ERROR_CHECK(esp_wifi_start());

    ESP_LOGI(kTag, "Wi-Fi AP started: %s", kApSsid);
}

}
