# Hardware

## Components

- ESP32 Devkit V1.
- MPU6050.

## Wiring

Use the following initial pin assignment unless the firmware configuration is changed:

| MPU6050 | ESP32 DevKit V1 |
|---|---|
| VCC | 3V3 |
| GND | GND |
| SDA | GPIO 21 |
| SCL | GPIO 22 |
| AD0 | GND |

The initial I2C address is `0x68`. Moving AD0 high selects `0x69` where supported.

Use short wires and safe pull-up levels. The MPU6050 IC is normally powered at approximately 3.3 V. Verify the exact breakout board's regulator and level-shifter design; do not assume that every breakout is 5 V tolerant.