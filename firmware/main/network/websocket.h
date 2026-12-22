#pragma once

#include "esp_http_server.h"

#include <cstdint>

namespace imu_lab {

void start_websocket_task();
void websocket_set_server(httpd_handle_t server);
esp_err_t websocket_handler(httpd_req_t* request);
esp_err_t websocket_post_handshake_handler(httpd_req_t* request);
esp_err_t websocket_add_client(int socket);
void websocket_remove_client(int socket);

}
