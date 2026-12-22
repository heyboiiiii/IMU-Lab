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
constexpr size_t kStaticUriMaxLength = 160;
constexpr size_t kStaticChunkSize = 1024;

void send_json(httpd_req_t* request, int status, cJSON* json) {
    char* text = cJSON_PrintUnformatted(json);
    cJSON_Delete(json);
    const char* status_text = "400 Bad Request";
    if (status == 200) status_text = "200 OK";
    if (status == 409) status_text = "409 Conflict";
    if (status == 503) status_text = "503 Service Unavailable";
    httpd_resp_set_status(request, status_text);
    httpd_resp_set_type(request, "application/json");
    if (text == nullptr) {
        httpd_resp_sendstr(request, "{\"error\":\"serialization_failed\"}");
        return;
    }
    httpd_resp_sendstr(request, text);
    cJSON_free(text);
}

const char* calibration_status_name(CalibrationStatus status) {
    switch (status) {
        case CalibrationStatus::Running: return "running";
        case CalibrationStatus::Accepted: return "accepted";
        case CalibrationStatus::Rejected: return "rejected";
        case CalibrationStatus::Idle: return "idle";
    }
    return "idle";
}

cJSON* vec_json(const Vec3& value) {
    cJSON* object = cJSON_CreateObject();
    cJSON_AddNumberToObject(object, "x", value.x);
    cJSON_AddNumberToObject(object, "y", value.y);
    cJSON_AddNumberToObject(object, "z", value.z);
    return object;
}

esp_err_t send_static_file(httpd_req_t* request,
                           const char* path,
                           const char* content_type,
                           bool immutable,
                           bool unavailable_if_missing = false,
                           bool prefer_gzip = false) {
    char compressed_path[sizeof("/spiffs") + kStaticUriMaxLength + 4] = {};
    FILE* file = nullptr;
    bool gzip_encoded = false;
    if (prefer_gzip) {
        size_t encoding_length =
            httpd_req_get_hdr_value_len(request, "Accept-Encoding");
        char encoding[96] = {};
        if (encoding_length > 0 && encoding_length < sizeof(encoding) &&
            httpd_req_get_hdr_value_str(request,
                                        "Accept-Encoding",
                                        encoding,
                                        sizeof(encoding)) == ESP_OK &&
            std::strstr(encoding, "gzip") != nullptr) {
            const int compressed_length =
                std::snprintf(compressed_path,
                              sizeof(compressed_path),
                              "%s.gz",
                              path);
            if (compressed_length >= 0 &&
                static_cast<size_t>(compressed_length) < sizeof(compressed_path)) {
                file = std::fopen(compressed_path, "rb");
                gzip_encoded = file != nullptr;
            }
        }
    }
    if (file == nullptr) file = std::fopen(path, "rb");
    if (file == nullptr) {
        if (unavailable_if_missing) {
            ESP_LOGE(kTag, "Web application is missing from SPIFFS");
            httpd_resp_set_status(request, "503 Service Unavailable");
            httpd_resp_set_type(request, "application/json");
            httpd_resp_sendstr(request, "{\"error\":\"web_assets_not_found\"}");
            return ESP_OK;
        }
        ESP_LOGW(kTag, "Static asset not found: %s", path);
        httpd_resp_send_err(request, HTTPD_404_NOT_FOUND, "Asset not found");
        return ESP_OK;
    }

    httpd_resp_set_type(request, content_type);
    httpd_resp_set_hdr(request,
                       "Cache-Control",
                       immutable ? "public, max-age=31536000, immutable" : "no-cache");
    if (gzip_encoded) {
        httpd_resp_set_hdr(request, "Content-Encoding", "gzip");
        httpd_resp_set_hdr(request, "Vary", "Accept-Encoding");
    }

    char buffer[kStaticChunkSize];
    size_t read = 0;
    esp_err_t result = ESP_OK;
    while ((read = std::fread(buffer, 1, sizeof(buffer), file)) > 0) {
        result = httpd_resp_send_chunk(request, buffer, read);
        if (result != ESP_OK) break;
    }
    const bool read_failed = std::ferror(file) != 0;
    std::fclose(file);

    if (result != ESP_OK) return result;
    if (read_failed) {
        ESP_LOGE(kTag, "Failed while reading static asset: %s", path);
        return ESP_FAIL;
    }
    return httpd_resp_send_chunk(request, nullptr, 0);
}

const char* content_type_for_uri(const char* uri) {
    const char* extension = std::strrchr(uri, '.');
    if (extension == nullptr) return "application/octet-stream";
    if (std::strcmp(extension, ".js") == 0) return "text/javascript";
    if (std::strcmp(extension, ".css") == 0) return "text/css";
    if (std::strcmp(extension, ".svg") == 0) return "image/svg+xml";
    if (std::strcmp(extension, ".json") == 0) return "application/json";
    if (std::strcmp(extension, ".woff2") == 0) return "font/woff2";
    return "application/octet-stream";
}

bool valid_static_uri(const char* uri) {
    if (std::strcmp(uri, "/imu.svg") == 0) return true;
    if (std::strncmp(uri, "/assets/", 8) != 0 || std::strstr(uri, "..") != nullptr) {
        return false;
    }
    for (const char* character = uri; *character != '\0'; ++character) {
        const char value = *character;
        const bool valid =
            (value >= 'a' && value <= 'z') ||
            (value >= 'A' && value <= 'Z') ||
            (value >= '0' && value <= '9') ||
            value == '/' || value == '.' || value == '-' || value == '_';
        if (!valid) return false;
    }
    return true;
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

    cJSON* calibration = cJSON_CreateObject();
    const CalibrationStatus calibration_status = app_state().gyro_calibration_status();
    cJSON_AddStringToObject(calibration,
                            "status",
                            calibration_status_name(calibration_status));
    cJSON_AddNumberToObject(calibration, "samples",
                            app_state().gyro_calibration_count());
    cJSON_AddNumberToObject(calibration, "target_samples",
                            app_state().gyro_calibration_target());
    if (calibration_status == CalibrationStatus::Accepted) {
        const CalibrationData result = app_state().gyro_calibration_result();
        if (result.gyro_valid) {
            cJSON_AddItemToObject(calibration,
                                  "gyro_bias_dps",
                                  vec_json(result.gyro_bias_dps));
        }
    }
    cJSON_AddItemToObject(root, "gyro_calibration", calibration);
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
    if (app_state().gyro_calibration_status() == CalibrationStatus::Running) {
        cJSON* error = cJSON_CreateObject();
        cJSON_AddStringToObject(error, "error", "calibration_already_running");
        send_json(request, 409, error);
        return ESP_OK;
    }
    app_state().start_gyro_calibration(kSensorSampleRateHz * 5);
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "running");
    cJSON_AddNumberToObject(root, "target_samples", kSensorSampleRateHz * 5);
    send_json(request, 200, root);
    return ESP_OK;
}

esp_err_t gyro_calibration_cancel_handler(httpd_req_t* request) {
    if (app_state().gyro_calibration_status() != CalibrationStatus::Running) {
        cJSON* error = cJSON_CreateObject();
        cJSON_AddStringToObject(error, "error", "calibration_not_running");
        send_json(request, 409, error);
        return ESP_OK;
    }
    app_state().cancel_gyro_calibration();
    cJSON* root = cJSON_CreateObject();
    cJSON_AddStringToObject(root, "status", "cancelled");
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
    return send_static_file(request,
                            "/spiffs/index.html",
                            "text/html",
                            false,
                            true);
}

esp_err_t static_asset_handler(httpd_req_t* request) {
    char uri[kStaticUriMaxLength] = {};
    const size_t uri_length = std::strcspn(request->uri, "?");
    if (uri_length == 0 || uri_length >= sizeof(uri)) {
        httpd_resp_send_err(request, HTTPD_414_URI_TOO_LONG, "Invalid asset path");
        return ESP_OK;
    }
    std::memcpy(uri, request->uri, uri_length);
    uri[uri_length] = '\0';

    if (!valid_static_uri(uri)) {
        httpd_resp_send_err(request, HTTPD_404_NOT_FOUND, "Asset not found");
        return ESP_OK;
    }

    char path[sizeof("/spiffs") + sizeof(uri)] = {};
    const int written = std::snprintf(path, sizeof(path), "/spiffs%s", uri);
    if (written < 0 || static_cast<size_t>(written) >= sizeof(path)) {
        httpd_resp_send_err(request, HTTPD_414_URI_TOO_LONG, "Invalid asset path");
        return ESP_OK;
    }
    return send_static_file(request,
                            path,
                            content_type_for_uri(uri),
                            std::strncmp(uri, "/assets/", 8) == 0,
                            false,
                            std::strstr(uri, ".js") != nullptr ||
                                std::strstr(uri, ".css") != nullptr);
}

void websocket_disconnect_handler(httpd_handle_t, int socket) {
    websocket_remove_client(socket);
}
}

void start_http_server() {
    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;
    config.max_uri_handlers = 20;
    config.lru_purge_enable = true;
    config.close_fn = websocket_disconnect_handler;

    httpd_handle_t server = nullptr;
    esp_err_t err = httpd_start(&server, &config);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "HTTP server start failed: %s", esp_err_to_name(err));
        return;
    }

    websocket_set_server(server);

    const httpd_uri_t routes[] = {
        {"/", HTTP_GET, root_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/health", HTTP_GET, health_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/status", HTTP_GET, status_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/config", HTTP_GET, config_get_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/config", HTTP_POST, config_post_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/calibration/gyro", HTTP_POST, gyro_calibration_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/calibration/gyro/cancel", HTTP_POST, gyro_calibration_cancel_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/calibration/accelerometer", HTTP_POST, accelerometer_calibration_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/orientation/reset", HTTP_POST, orientation_reset_handler, nullptr, false, false, nullptr, nullptr},
        {"/api/calibration/reset", HTTP_POST, calibration_reset_handler, nullptr, false, false, nullptr, nullptr},
        {"/ws", HTTP_GET, websocket_handler, nullptr, true, false, nullptr,
         websocket_post_handshake_handler},
        {"/assets/*", HTTP_GET, static_asset_handler, nullptr, false, false, nullptr, nullptr},
        {"/imu.svg", HTTP_GET, static_asset_handler, nullptr, false, false, nullptr, nullptr},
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
