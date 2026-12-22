import type { DeviceConfig, DeviceStatus, Telemetry } from '../types/protocol'

export interface SessionMetadata {
  schema_version: 1
  protocol_version: 1
  firmware_version: string
  started_at: string
  ended_at: string | null
  config: DeviceConfig
  calibrated_at_start: boolean
  web_message_gaps: number | null
}

export interface MeasurementSession {
  metadata: SessionMetadata
  samples: Telemetry[]
}

export function createSessionMetadata(
  status: DeviceStatus,
  config: DeviceConfig,
  startedAt = new Date().toISOString(),
): SessionMetadata {
  return {
    schema_version: 1,
    protocol_version: 1,
    firmware_version: status.firmware_version,
    started_at: startedAt,
    ended_at: null,
    config,
    calibrated_at_start: status.calibrated,
    web_message_gaps: 0,
  }
}

function csvCell(value: string | number | boolean | null): string {
  if (value === null) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function sessionToCsv(session: MeasurementSession): string {
  const header = [
    'timestamp_us',
    'sequence',
    'message_sequence',
    'accel_x_g',
    'accel_y_g',
    'accel_z_g',
    'gyro_x_dps',
    'gyro_y_dps',
    'gyro_z_dps',
    'temperature_c',
    'quaternion_w',
    'quaternion_x',
    'quaternion_y',
    'quaternion_z',
    'roll_deg',
    'pitch_deg',
    'yaw_deg',
    'sensor_ok',
    'calibrated',
    'i2c_error_count',
    'missed_deadline_count',
    'firmware_version',
    'sample_rate_hz',
    'accel_range',
    'gyro_range',
    'calibrated_at_start',
    'web_message_gaps',
  ]
  const rows = session.samples.map((sample) =>
    [
      sample.timestamp_us,
      sample.sequence,
      sample.message_sequence ?? '',
      sample.accel_g.x,
      sample.accel_g.y,
      sample.accel_g.z,
      sample.gyro_dps.x,
      sample.gyro_dps.y,
      sample.gyro_dps.z,
      sample.temperature_c,
      sample.orientation.quaternion.w,
      sample.orientation.quaternion.x,
      sample.orientation.quaternion.y,
      sample.orientation.quaternion.z,
      sample.orientation.euler_deg.roll,
      sample.orientation.euler_deg.pitch,
      sample.orientation.euler_deg.yaw,
      sample.quality.sensor_ok,
      sample.quality.calibrated,
      sample.quality.i2c_error_count,
      sample.quality.missed_deadline_count,
      session.metadata.firmware_version,
      session.metadata.config.sample_rate_hz,
      session.metadata.config.accel_range,
      session.metadata.config.gyro_range,
      session.metadata.calibrated_at_start,
      session.metadata.web_message_gaps,
    ]
      .map((cell) => csvCell(cell))
      .join(','),
  )
  return [header.join(','), ...rows].join('\r\n')
}

export function sessionToJson(session: MeasurementSession): string {
  return JSON.stringify(session, null, 2)
}

export const MAX_SESSION_SAMPLES = 12_000
