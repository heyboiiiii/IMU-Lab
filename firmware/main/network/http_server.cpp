#include "http_server.h"

#include "app_config.h"
#include "app_state.h"
#include "network/websocket.h"
#include "storage/calibration_store.h"

#include "cJSON.h"
#include "esp_http_server.h"
#include "esp_log.h"

#include <cstdio>
#include <cstring>

namespace imu_lab {

namespace {
constexpr char kTag[] = "http";

void send_json(httpd_req_t* request, int status, cJSON* json) {
    char* text = cJSON_PrintUnformatted(json);
    cJSON_Delete(json);
    httpd_resp_set_status(request, status == 200 ? "200 OK" : "400 Bad Request");
    httpd_resp_set_type(request, "application/json");
    if (text == nullptr) {
        httpd_resp_sendstr(request, "{\"error\":\"serialization_failed\"}");
        return;
    }
    httpd_resp_sendstr(request, text);
    cJSON_free(text);
}

esp_err_t health_handler(httpd_req_t* request) {
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "ok");
    cJSON_AddNumberToObject(root, "protocol_version", kProtocolVersion);
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t status_handler(httpd_req_t* request) {
    SensorDiagnostics diagnostics = app_state().get_diagnostics();
    cJSON* root = cJSON_CreateObject();
    cJSON_AddNumberToObject(root, "protocol_version", kProtocolVersion);
    cJSON_AddStringToObject(root, "firmware_version", "0.1.0");
    cJSON_AddBoolToObject(root, "sensor_detected", diagnostics.sensor_ok);
    cJSON_AddBoolToObject(root, "calibrated", diagnostics.calibrated);
    cJSON_AddNumberToObject(root, "sequence", diagnostics.sequence);
    cJSON_AddNumberToObject(root, "i2c_error_count", diagnostics.i2c_error_count);
    cJSON_AddNumberToObject(root, "missed_deadline_count",
                            diagnostics.missed_deadline_count);
    cJSON_AddNumberToObject(root, "websocket_clients",
                            app_state().websocket_clients());
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t config_get_handler(httpd_req_t* request) {
    cJSON* root = cJSON_CreateObject();
    cJSON_AddNumberToObject(root, "protocol_version", kProtocolVersion);
    cJSON_AddNumberToObject(root, "sample_rate_hz", kSensorSampleRateHz);
    cJSON_AddNumberToObject(root, "telemetry_rate_hz", kTelemetryRateHz);
    cJSON_AddStringToObject(root, "accel_range", "+/-2g");
    cJSON_AddStringToObject(root, "gyro_range", "+/-250dps");
    cJSON_AddNumberToObject(root, "i2c_frequency_hz", kI2cFrequencyHz);
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t config_post_handler(httpd_req_t* request) {
    if (request->content_len <= 0 || request->content_len > 1024) {
        cJSON* error = cJSON_CreateObject();
        cJSON_AddStringToObject(error, "error", "invalid_request_size");
        send_json(request, 400, error);
        return ESP_OK;
    }

    char body[1025] = {};
    int received = httpd_req_recv(request, body, request->content_len);
    if (received != request->content_len) {
        cJSON* error = cJSON_CreateObject();
        cJSON_AddStringToObject(error, "error", "request_read_failed");
        send_json(request, 400, error);
        return ESP_OK;
    }

    cJSON* config = cJSON_Parse(body);
    if (config == nullptr) {
        cJSON* error = cJSON_CreateObject();
        cJSON_AddStringToObject(error, "error", "invalid_json");
        send_json(request, 400, error);
        return ESP_OK;
    }

    cJSON* rejected = cJSON_GetObjectItemCaseSensitive(config, "unknown");
    cJSON_Delete(config);
    if (rejected != nullptr) {
        cJSON* error = cJSON_CreateObject();
        cJSON_AddStringToObject(error, "error", "unsupported_configuration");
        send_json(request, 400, error);
        return ESP_OK;
    }

    cJSON* accepted = cJSON_CreateObject();
    cJSON_AddStringToObject(accepted, "status", "accepted");
    cJSON_AddStringToObject(accepted, "reason",
                            "configuration changes require a firmware revision");
    send_json(request, 400, accepted);
    return ESP_OK;
}

esp_err_t gyro_calibration_handler(httpd_req_t* request) {
    app_state().start_gyro_calibration(kSensorSampleRateHz * 5);
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "running");
    cJSON_AddNumberToObject(root, "target_samples", kSensorSampleRateHz * 5);
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t accelerometer_calibration_handler(httpd_req_t* request) {
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "not_implemented");
    cJSON_AddStringToObject(root, "reason",
                            "Six-position accelerometer calibration is not enabled");
    send_json(request, 400, root);
    return ESP_OK;
}

esp_err_t orientation_reset_handler(httpd_req_t* request) {
    app_state().reset_orientation();
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "reset_requested");
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t calibration_reset_handler(httpd_req_t* request) {
    app_state().reset_calibration();
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "reset_requested");
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t root_handler(httpd_req_t* request) {
    return httpd_resp_send(request,
                           "<html><body><h1>IMU Lab</h1>"
                           "<p>Firmware is running.</p></body></html>",
                           HTTPD_RESP_USE_STRLEN);
}

esp_err_t websocket_disconnect_handler(httpd_handle_t, int socket) {
    websocket_remove_client(socket);
    return ESP_OK;
}
}

void start_http_server() {
    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;
    config.max_uri_handlers = 18;
    config.lru_purge_enable = true;

    httpd_handle_t server = nullptr;
    esp_err_t err = httpd_start(&server, &config);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "HTTP server start failed: %s", esp_err_to_name(err));
        return;
    }

    websocket_set_server(server);

    const httpd_uri_t routes[] = {
        {"/", HTTP_GET, root_handler, nullptr, false, false, nullptr},
        {"/api/health", HTTP_GET, health_handler, nullptr, false, false, nullptr},
        {"/api/status", HTTP_GET, status_handler, nullptr, false, false, nullptr},
        {"/api/config", HTTP_GET, config_get_handler, nullptr, false, false, nullptr},
        {"/api/config", HTTP_POST, config_post_handler, nullptr, false, false, nullptr},
        {"/api/calibration/gyro", HTTP_POST, gyro_calibration_handler, nullptr, false, false, nullptr},
        {"/api/calibration/accelerometer", HTTP_POST, accelerometer_calibration_handler, nullptr, false, false, nullptr},
        {"/api/orientation/reset", HTTP_POST, orientation_reset_handler, nullptr, false, false, nullptr},
        {"/api/calibration/reset", HTTP_POST, calibration_reset_handler, nullptr, false, false, nullptr},
        {"/ws", HTTP_GET, websocket_handler, nullptr, false, true, nullptr},
    };

    for (const httpd_uri_t& route : routes) {
        ESP_ERROR_CHECK(httpd_register_uri_handler(server, &route));
    }

    httpd_register_err_handler(server, HTTPD_404_NOT_FOUND,
        [](httpd_req_t* request, httpd_err_code_t) -> esp_err_t {
            httpd_resp_set_status(request, "404 Not Found");
            httpd_resp_set_type(request, "application/json");
            httpd_resp_sendstr(request, "{\"error\":\"not_found\"}");
            return ESP_OK;
        });

    ESP_LOGI(kTag, "HTTP server started");
}

}
