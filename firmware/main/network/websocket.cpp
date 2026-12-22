#include "websocket.h"

#include "app_config.h"
#include "app_state.h"

#include "cJSON.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace imu_lab {

namespace {
constexpr char kTag[] = "websocket";
constexpr int kMaxClients = 4;
int client_fds[kMaxClients] = {};
SemaphoreHandle_t clients_mutex;
httpd_handle_t server_handle = nullptr;

void broadcast_text(const char* text) {
    if (server_handle == nullptr) {
        return;
    }
    if (xSemaphoreTake(clients_mutex, pdMS_TO_TICKS(20)) != pdTRUE) {
        return;
    }

    for (int fd : client_fds) {
        if (fd <= 0) continue;
        httpd_ws_frame_t frame = {};
        frame.type = HTTPD_WS_TYPE_TEXT;
        frame.payload = reinterpret_cast<uint8_t*>(const_cast<char*>(text));
        frame.len = strlen(text);
        esp_err_t err = httpd_ws_send_frame_async(server_handle,
                                                   fd,
                                                   &frame);
        if (err != ESP_OK) {
            ESP_LOGD(kTag, "Client %d send failed: %s", fd, esp_err_to_name(err));
        }
    }
    xSemaphoreGive(clients_mutex);
}

cJSON* vec_json(const Vec3& value) {
    cJSON* object = cJSON_CreateObject();
    cJSON_AddNumberToObject(object, "x", value.x);
    cJSON_AddNumberToObject(object, "y", value.y);
    cJSON_AddNumberToObject(object, "z", value.z);
    return object;
}

void websocket_task(void*) {
    const TickType_t period = pdMS_TO_TICKS(1000 / kTelemetryRateHz);
    TickType_t last_wake = xTaskGetTickCount();
    uint32_t message_sequence = 0;

    for (;;) {
        vTaskDelayUntil(&last_wake, period);
        ProcessedTelemetry telemetry;
        if (!app_state().get_telemetry(telemetry)) {
            continue;
        }
        if (app_state().websocket_clients() == 0) {
            continue;
        }

        SensorDiagnostics diagnostics = app_state().get_diagnostics();
        cJSON* root = cJSON_CreateObject();
        cJSON_AddNumberToObject(root, "protocol_version", kProtocolVersion);
        cJSON_AddStringToObject(root, "type", "telemetry");
        cJSON_AddNumberToObject(root, "sequence", telemetry.sample.sequence);
        cJSON_AddNumberToObject(root, "message_sequence", ++message_sequence);
        cJSON_AddNumberToObject(root, "timestamp_us",
                                static_cast<double>(telemetry.sample.timestamp_us));
        cJSON_AddNumberToObject(root, "sample_rate_hz", kSensorSampleRateHz);

        cJSON_AddItemToObject(root, "accel_g", vec_json(telemetry.sample.accel_g));
        cJSON_AddItemToObject(root, "gyro_dps", vec_json(telemetry.sample.gyro_dps));
        cJSON_AddNumberToObject(root, "temperature_c", telemetry.sample.temperature_c);

        cJSON* orientation = cJSON_CreateObject();
        cJSON* quaternion = cJSON_CreateObject();
        cJSON_AddNumberToObject(quaternion, "w", telemetry.quaternion.w);
        cJSON_AddNumberToObject(quaternion, "x", telemetry.quaternion.x);
        cJSON_AddNumberToObject(quaternion, "y", telemetry.quaternion.y);
        cJSON_AddNumberToObject(quaternion, "z", telemetry.quaternion.z);
        cJSON_AddItemToObject(orientation, "quaternion", quaternion);

        cJSON* euler = cJSON_CreateObject();
        cJSON_AddNumberToObject(euler, "roll", telemetry.euler.roll_deg);
        cJSON_AddNumberToObject(euler, "pitch", telemetry.euler.pitch_deg);
        cJSON_AddNumberToObject(euler, "yaw", telemetry.euler.yaw_deg);
        cJSON_AddItemToObject(orientation, "euler_deg", euler);
        cJSON_AddItemToObject(root, "orientation", orientation);

        cJSON* quality = cJSON_CreateObject();
        cJSON_AddBoolToObject(quality, "sensor_ok", diagnostics.sensor_ok);
        cJSON_AddBoolToObject(quality, "calibrated", diagnostics.calibrated);
        cJSON_AddBoolToObject(quality, "yaw_drift_warning", true);
        cJSON_AddNumberToObject(quality, "i2c_error_count", diagnostics.i2c_error_count);
        cJSON_AddNumberToObject(quality, "missed_deadline_count",
                                diagnostics.missed_deadline_count);
        cJSON_AddItemToObject(root, "quality", quality);

        char* text = cJSON_PrintUnformatted(root);
        cJSON_Delete(root);
        if (text != nullptr) {
            broadcast_text(text);
            cJSON_free(text);
        }
    }
}
}

void start_websocket_task() {
    clients_mutex = xSemaphoreCreateMutex();
    xTaskCreate(websocket_task,
                "websocket_task",
                6144,
                nullptr,
                4,
                nullptr);
}

void websocket_set_server(httpd_handle_t server) {
    server_handle = server;
}

esp_err_t websocket_add_client(int socket) {
    if (clients_mutex == nullptr) {
        ESP_LOGE(kTag, "Client list mutex is not initialized");
        return ESP_ERR_INVALID_STATE;
    }
    if (xSemaphoreTake(clients_mutex, pdMS_TO_TICKS(20)) != pdTRUE) {
        ESP_LOGE(kTag, "Failed to lock client list while registering socket %d", socket);
        return ESP_ERR_TIMEOUT;
    }

    bool registered = false;
    for (int& fd : client_fds) {
        if (fd == socket) {
            registered = true;
            break;
        }
        if (fd == 0) {
            fd = socket;
            registered = true;
            break;
        }
    }
    if (!registered) {
        xSemaphoreGive(clients_mutex);
        ESP_LOGW(kTag, "WebSocket client limit (%d) reached", kMaxClients);
        return ESP_ERR_INVALID_STATE;
    }

    uint32_t count = 0;
    for (int fd : client_fds) {
        if (fd > 0) ++count;
    }
    app_state().set_websocket_clients(count);
    xSemaphoreGive(clients_mutex);
    return ESP_OK;
}

void websocket_remove_client(int socket) {
    if (clients_mutex == nullptr ||
        xSemaphoreTake(clients_mutex, pdMS_TO_TICKS(20)) != pdTRUE) {
        ESP_LOGE(kTag, "Failed to lock client list while removing socket %d", socket);
        return;
    }
    for (int& fd : client_fds) {
        if (fd == socket) {
            fd = 0;
        }
    }
    uint32_t count = 0;
    for (int fd : client_fds) {
        if (fd > 0) ++count;
    }
    app_state().set_websocket_clients(count);
    xSemaphoreGive(clients_mutex);
}

// ESP-IDF skips the URI handler for the upgrade request itself.
esp_err_t websocket_post_handshake_handler(httpd_req_t* request) {
    return websocket_add_client(httpd_req_to_sockfd(request));
}

esp_err_t websocket_handler(httpd_req_t* request) {
    httpd_ws_frame_t frame = {};
    esp_err_t err = httpd_ws_recv_frame(request, &frame, 0);
    if (err != ESP_OK) {
        return err;
    }
    if (frame.len == 0) {
        return ESP_OK;
    }

    uint8_t* payload = static_cast<uint8_t*>(calloc(1, frame.len + 1));
    if (payload == nullptr) {
        return ESP_ERR_NO_MEM;
    }
    frame.payload = payload;
    err = httpd_ws_recv_frame(request, &frame, frame.len);
    if (err == ESP_OK && frame.type == HTTPD_WS_TYPE_TEXT) {
        cJSON* command = cJSON_Parse(reinterpret_cast<const char*>(payload));
        cJSON* root = cJSON_CreateObject();
        cJSON_AddNumberToObject(root, "protocol_version", kProtocolVersion);
        cJSON_AddStringToObject(root, "type", "ack");

        if (command == nullptr) {
            cJSON_AddStringToObject(root, "command", "unknown");
            cJSON_AddStringToObject(root, "status", "rejected");
            cJSON_AddStringToObject(root, "reason", "invalid_json");
        } else {
            cJSON* command_id = cJSON_GetObjectItemCaseSensitive(command, "command");
            cJSON* version = cJSON_GetObjectItemCaseSensitive(command, "protocol_version");
            if (version == nullptr || !cJSON_IsNumber(version) ||
                static_cast<uint32_t>(version->valueint) != kProtocolVersion ||
                command_id == nullptr || !cJSON_IsString(command_id)) {
                cJSON_AddStringToObject(root, "command",
                                        command_id && cJSON_IsString(command_id)
                                            ? command_id->valuestring : "unknown");
                cJSON_AddStringToObject(root, "status", "rejected");
                cJSON_AddStringToObject(root, "reason", "invalid_command");
            } else if (strcmp(command_id->valuestring, "reset_orientation") == 0) {
                app_state().reset_orientation();
                cJSON_AddStringToObject(root, "command", "reset_orientation");
                cJSON_AddStringToObject(root, "status", "accepted");
            } else if (strcmp(command_id->valuestring, "start_gyro_calibration") == 0) {
                app_state().start_gyro_calibration(kSensorSampleRateHz * 5);
                cJSON_AddStringToObject(root, "command", "start_gyro_calibration");
                cJSON_AddStringToObject(root, "status", "accepted");
            } else {
                cJSON_AddStringToObject(root, "command", command_id->valuestring);
                cJSON_AddStringToObject(root, "status", "rejected");
                cJSON_AddStringToObject(root, "reason", "unknown_command");
            }
            cJSON_Delete(command);
        }

        char* text = cJSON_PrintUnformatted(root);
        cJSON_Delete(root);
        if (text != nullptr) {
            httpd_ws_frame_t ack = {};
            ack.type = HTTPD_WS_TYPE_TEXT;
            ack.payload = reinterpret_cast<uint8_t*>(text);
            ack.len = strlen(text);
            httpd_ws_send_frame(request, &ack);
            cJSON_free(text);
        }
    }

    free(payload);
    return err;
}

}
