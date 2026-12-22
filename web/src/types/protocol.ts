export interface Vector3 {
  x: number
  y: number
  z: number
}

export interface QuaternionWxyz {
  w: number
  x: number
  y: number
  z: number
}

export interface Telemetry {
  protocol_version: 1
  type: 'telemetry'
  sequence: number
  message_sequence?: number
  timestamp_us: number
  sample_rate_hz: number
  accel_g: Vector3
  gyro_dps: Vector3
  temperature_c: number
  orientation: {
    quaternion: QuaternionWxyz
    euler_deg: {
      roll: number
      pitch: number
      yaw: number
    }
  }
  quality: {
    sensor_ok: boolean
    calibrated: boolean
    yaw_drift_warning: boolean
    i2c_error_count: number
    missed_deadline_count: number
  }
}

export type CalibrationState = 'idle' | 'running' | 'accepted' | 'rejected'

export interface GyroCalibrationStatus {
  status: CalibrationState
  samples: number
  target_samples: number
  gyro_bias_dps?: Vector3
}

export interface DeviceStatus {
  protocol_version: 1
  firmware_version: string
  sensor_detected: boolean
  calibrated: boolean
  sequence: number
  i2c_error_count: number
  missed_deadline_count: number
  websocket_clients: number
  gyro_calibration: GyroCalibrationStatus | null
}

export interface DeviceConfig {
  protocol_version: 1
  sample_rate_hz: number
  telemetry_rate_hz: number
  accel_range: string
  gyro_range: string
  i2c_frequency_hz: number
}
