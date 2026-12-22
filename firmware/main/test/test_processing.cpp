#include "unity.h"

#include "../sensor/mpu6050_registers.h"
#include "../processing/processing_math.h"
#include "../processing/calibration.h"

#include <cmath>

namespace {
using namespace imu_lab;

void test_signed_register_decoding() {
    const uint8_t negative[] = {0xFF, 0x80};
    TEST_ASSERT_EQUAL_INT16(-128, decode_be_i16(negative));

    const uint8_t positive[] = {0x01, 0x00};
    TEST_ASSERT_EQUAL_INT16(256, decode_be_i16(positive));
}

void test_accel_conversion_g2() {
    RawSample raw;
    raw.accel_x = 16384;
    raw.accel_y = -8192;
    raw.accel_z = 0;
    const Vec3 converted = raw_accel_to_g(raw, AccelerometerRange::G2);
    TEST_ASSERT_FLOAT_WITHIN(0.001f, 1.0f, converted.x);
    TEST_ASSERT_FLOAT_WITHIN(0.001f, -0.5f, converted.y);
    TEST_ASSERT_FLOAT_WITHIN(0.001f, 0.0f, converted.z);
}

void test_gyro_conversion_dps250() {
    RawSample raw;
    raw.gyro_x = 131;
    raw.gyro_y = -262;
    raw.gyro_z = 655;
    const Vec3 converted = raw_gyro_to_dps(raw, GyroscopeRange::DPS250);
    TEST_ASSERT_FLOAT_WITHIN(0.02f, 1.0f, converted.x);
    TEST_ASSERT_FLOAT_WITHIN(0.02f, -2.0f, converted.y);
    TEST_ASSERT_FLOAT_WITHIN(0.02f, 5.0f, converted.z);
}

void test_quaternion_normalization() {
    const Quaternion q = normalize_quaternion({1.0f, 2.0f, 3.0f, 4.0f});
    const float length =
        std::sqrt(q.w * q.w + q.x * q.x + q.y * q.y + q.z * q.z);
    TEST_ASSERT_FLOAT_WITHIN(0.0001f, 1.0f, length);
    TEST_ASSERT_TRUE(is_valid_quaternion(q));

    TEST_ASSERT_FALSE(is_valid_quaternion({NAN, 0.0f, 0.0f, 0.0f}));
    TEST_ASSERT_FALSE(is_valid_quaternion({0.0f, 0.0f, 0.0f, 0.0f}));
}

void test_temperature_conversion() {
    TEST_ASSERT_FLOAT_WITHIN(0.01f, 36.53f, raw_temperature_to_c(0));
}

void test_gyro_calibration_accepts_stationary_samples() {
    GyroCalibration calibration;
    calibration.start(10);
    for (uint32_t i = 0; i < 10; ++i) {
        calibration.add_sample({0.1f, -0.1f, 0.05f});
    }
    TEST_ASSERT_EQUAL(CalibrationStatus::Accepted, calibration.status());
    const CalibrationData result = calibration.result();
    TEST_ASSERT_TRUE(result.gyro_valid);
    TEST_ASSERT_FLOAT_WITHIN(0.01f, 0.1f, result.gyro_bias_dps.x);
}

void test_gyro_calibration_rejects_motion() {
    GyroCalibration calibration;
    calibration.start(4);
    calibration.add_sample({0.0f, 0.0f, 0.0f});
    calibration.add_sample({5.0f, 0.0f, 0.0f});
    calibration.add_sample({0.0f, 0.0f, 0.0f});
    calibration.add_sample({5.0f, 0.0f, 0.0f});
    TEST_ASSERT_EQUAL(CalibrationStatus::Rejected, calibration.status());
}

}

extern "C" void app_main_test_processing() {
    UNITY_BEGIN();
    RUN_TEST(test_signed_register_decoding);
    RUN_TEST(test_accel_conversion_g2);
    RUN_TEST(test_gyro_conversion_dps250);
    RUN_TEST(test_quaternion_normalization);
    RUN_TEST(test_temperature_conversion);
    RUN_TEST(test_gyro_calibration_accepts_stationary_samples);
    RUN_TEST(test_gyro_calibration_rejects_motion);
    UNITY_END();
}
