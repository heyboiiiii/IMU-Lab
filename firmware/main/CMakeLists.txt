idf_component_register(
    SRCS
        "app_main.cpp"
        "app_state.cpp"
        "test/test_processing.cpp"
        "sensor/mpu6050_registers.cpp"
        "sensor/mpu6050.cpp"
        "sensor/sensor_task.cpp"
        "processing/processing_math.cpp"
        "processing/calibration.cpp"
        "processing/orientation_filter.cpp"
        "network/wifi_manager.cpp"
        "network/http_server.cpp"
        "network/websocket.cpp"
        "storage/filesystem.cpp"
        "storage/calibration_store.cpp"
    INCLUDE_DIRS
        "."
    REQUIRES
        esp_driver_i2c
        esp_http_server
        esp_wifi
        esp_netif
        nvs_flash
        spiffs
        esp_timer
        unity
    PRIV_REQUIRES
        espressif__cjson
)

set(WEB_ASSETS_DIR "${CMAKE_CURRENT_LIST_DIR}/../../web/dist")
if(EXISTS "${WEB_ASSETS_DIR}/index.html")
    spiffs_create_partition_image(storage "${WEB_ASSETS_DIR}" FLASH_IN_PROJECT)
else()
    message(STATUS "Web assets not built; build web/ before packaging the SPIFFS image")
endif()
