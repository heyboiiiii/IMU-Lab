import type {
  CalibrationState,
  DeviceConfig,
  DeviceStatus,
  GyroCalibrationStatus,
  QuaternionWxyz,
  Telemetry,
  Vector3,
} from '../types/protocol'

export class ProtocolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProtocolError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ProtocolError(`${name} must be a finite number`)
  }
  return value
}

function counter(value: unknown, name: string): number {
  const parsed = finiteNumber(value, name)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 0xffff_ffff) {
    throw new ProtocolError(`${name} must be an unsigned 32-bit integer`)
  }
  return parsed
}

function boolean(value: unknown, name: string): boolean {
  if (typeof value !== 'boolean') {
    throw new ProtocolError(`${name} must be a boolean`)
  }
  return value
}

function vector3(value: unknown, name: string): Vector3 {
  if (!isRecord(value)) {
    throw new ProtocolError(`${name} must be an object`)
  }
  return {
    x: finiteNumber(value.x, `${name}.x`),
    y: finiteNumber(value.y, `${name}.y`),
    z: finiteNumber(value.z, `${name}.z`),
  }
}

function quaternion(value: unknown): QuaternionWxyz {
  if (!isRecord(value)) {
    throw new ProtocolError('orientation.quaternion must be an object')
  }
  const parsed = {
    w: finiteNumber(value.w, 'orientation.quaternion.w'),
    x: finiteNumber(value.x, 'orientation.quaternion.x'),
    y: finiteNumber(value.y, 'orientation.quaternion.y'),
    z: finiteNumber(value.z, 'orientation.quaternion.z'),
  }
  const magnitude = Math.hypot(parsed.w, parsed.x, parsed.y, parsed.z)
  if (magnitude < 1e-6) {
    throw new ProtocolError('orientation.quaternion has zero magnitude')
  }
  return parsed
}

function protocolVersion(value: unknown): 1 {
  if (value !== 1) {
    throw new ProtocolError('Unsupported protocol version')
  }
  return 1
}

export function parseTelemetry(value: unknown): Telemetry {
  if (!isRecord(value)) {
    throw new ProtocolError('Telemetry must be an object')
  }
  if (value.type !== 'telemetry') {
    throw new ProtocolError('Unexpected WebSocket message type')
  }
  protocolVersion(value.protocol_version)
  const timestampUs = finiteNumber(value.timestamp_us, 'timestamp_us')
  if (timestampUs < 0) {
    throw new ProtocolError('timestamp_us must be non-negative')
  }
  if (!isRecord(value.orientation) || !isRecord(value.orientation.euler_deg)) {
    throw new ProtocolError('orientation fields are missing')
  }
  if (!isRecord(value.quality)) {
    throw new ProtocolError('quality must be an object')
  }

  const messageSequence =
    value.message_sequence === undefined
      ? undefined
      : counter(value.message_sequence, 'message_sequence')

  return {
    protocol_version: 1,
    type: 'telemetry',
    sequence: counter(value.sequence, 'sequence'),
    ...(messageSequence === undefined ? {} : { message_sequence: messageSequence }),
    timestamp_us: timestampUs,
    sample_rate_hz: finiteNumber(value.sample_rate_hz, 'sample_rate_hz'),
    accel_g: vector3(value.accel_g, 'accel_g'),
    gyro_dps: vector3(value.gyro_dps, 'gyro_dps'),
    temperature_c: finiteNumber(value.temperature_c, 'temperature_c'),
    orientation: {
      quaternion: quaternion(value.orientation.quaternion),
      euler_deg: {
        roll: finiteNumber(value.orientation.euler_deg.roll, 'orientation.euler_deg.roll'),
        pitch: finiteNumber(value.orientation.euler_deg.pitch, 'orientation.euler_deg.pitch'),
        yaw: finiteNumber(value.orientation.euler_deg.yaw, 'orientation.euler_deg.yaw'),
      },
    },
    quality: {
      sensor_ok: boolean(value.quality.sensor_ok, 'quality.sensor_ok'),
      calibrated: boolean(value.quality.calibrated, 'quality.calibrated'),
      yaw_drift_warning: boolean(value.quality.yaw_drift_warning, 'quality.yaw_drift_warning'),
      i2c_error_count: counter(value.quality.i2c_error_count, 'quality.i2c_error_count'),
      missed_deadline_count: counter(
        value.quality.missed_deadline_count,
        'quality.missed_deadline_count',
      ),
    },
  }
}

function parseCalibration(value: unknown): GyroCalibrationStatus | null {
  if (value === undefined) {
    return null
  }
  if (!isRecord(value)) {
    throw new ProtocolError('gyro_calibration must be an object')
  }
  const statuses: CalibrationState[] = ['idle', 'running', 'accepted', 'rejected']
  const status = statuses.find((candidate) => candidate === value.status)
  if (status === undefined) {
    throw new ProtocolError('gyro_calibration.status is invalid')
  }
  const bias = value.gyro_bias_dps
  return {
    status,
    samples: counter(value.samples, 'gyro_calibration.samples'),
    target_samples: counter(value.target_samples, 'gyro_calibration.target_samples'),
    ...(bias === undefined ? {} : { gyro_bias_dps: vector3(bias, 'gyro_calibration.gyro_bias_dps') }),
  }
}

export function parseDeviceStatus(value: unknown): DeviceStatus {
  if (!isRecord(value)) {
    throw new ProtocolError('Device status must be an object')
  }
  protocolVersion(value.protocol_version)
  if (typeof value.firmware_version !== 'string') {
    throw new ProtocolError('firmware_version must be a string')
  }
  return {
    protocol_version: 1,
    firmware_version: value.firmware_version,
    sensor_detected: boolean(value.sensor_detected, 'sensor_detected'),
    calibrated: boolean(value.calibrated, 'calibrated'),
    sequence: counter(value.sequence, 'sequence'),
    i2c_error_count: counter(value.i2c_error_count, 'i2c_error_count'),
    missed_deadline_count: counter(value.missed_deadline_count, 'missed_deadline_count'),
    websocket_clients: counter(value.websocket_clients, 'websocket_clients'),
    gyro_calibration: parseCalibration(value.gyro_calibration),
  }
}

export function parseDeviceConfig(value: unknown): DeviceConfig {
  if (!isRecord(value)) {
    throw new ProtocolError('Device configuration must be an object')
  }
  protocolVersion(value.protocol_version)
  if (typeof value.accel_range !== 'string' || typeof value.gyro_range !== 'string') {
    throw new ProtocolError('Sensor ranges must be strings')
  }
  return {
    protocol_version: 1,
    sample_rate_hz: finiteNumber(value.sample_rate_hz, 'sample_rate_hz'),
    telemetry_rate_hz: finiteNumber(value.telemetry_rate_hz, 'telemetry_rate_hz'),
    accel_range: value.accel_range,
    gyro_range: value.gyro_range,
    i2c_frequency_hz: finiteNumber(value.i2c_frequency_hz, 'i2c_frequency_hz'),
  }
}
