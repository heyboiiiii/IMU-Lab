import { describe, expect, it } from 'vitest'
import { ProtocolError, parseTelemetry } from './protocol'
import { sequenceDelta, toThreeQuaternion } from './orientation'

const validMessage = {
  protocol_version: 1,
  type: 'telemetry',
  sequence: 700,
  message_sequence: 280,
  timestamp_us: 123456789,
  sample_rate_hz: 100,
  accel_g: { x: 0.01, y: -0.02, z: 0.99 },
  gyro_dps: { x: 0.2, y: -0.1, z: 0.03 },
  temperature_c: 26.4,
  orientation: {
    quaternion: { w: 0.99, x: 0.01, y: -0.02, z: 0.04 },
    euler_deg: { roll: 1, pitch: -2, yaw: 4 },
  },
  quality: {
    sensor_ok: true,
    calibrated: false,
    yaw_drift_warning: true,
    i2c_error_count: 0,
    missed_deadline_count: 1,
  },
}

describe('telemetry protocol validation', () => {
  it('accepts a complete protocol v1 telemetry message', () => {
    expect(parseTelemetry(validMessage)).toMatchObject({
      sequence: 700,
      message_sequence: 280,
      accel_g: { z: 0.99 },
      quality: { sensor_ok: true },
    })
  })

  it('rejects unsupported versions, malformed values, and zero quaternions', () => {
    expect(() => parseTelemetry({ ...validMessage, protocol_version: 2 })).toThrow(ProtocolError)
    expect(() =>
      parseTelemetry({
        ...validMessage,
        orientation: {
          ...validMessage.orientation,
          quaternion: { w: 0, x: 0, y: 0, z: 0 },
        },
      }),
    ).toThrow('zero magnitude')
    expect(() => parseTelemetry({ ...validMessage, temperature_c: Number.NaN })).toThrow(
      'finite number',
    )
    expect(() => parseTelemetry('{malformed json')).toThrow('Telemetry must be an object')
  })
})

describe('orientation adapters', () => {
  it('normalizes and maps wire wxyz ordering to Three.js xyzw ordering', () => {
    expect(toThreeQuaternion({ w: 2, x: 0, y: 0, z: 0 })).toEqual({
      x: 0,
      y: 0,
      z: 0,
      w: 1,
    })
  })

  it('applies the right-handed X/Y view correction to identity and axis rotations', () => {
    const swappedIdentity = toThreeQuaternion(
      { w: 1, x: 0, y: 0, z: 0 },
      'swap-xy',
    )
    expect(swappedIdentity.x).toBeCloseTo(Math.SQRT1_2)
    expect(swappedIdentity.y).toBeCloseTo(Math.SQRT1_2)
    expect(swappedIdentity.z).toBeCloseTo(0)
    expect(swappedIdentity.w).toBeCloseTo(0)

    const halfTurnY = toThreeQuaternion(
      { w: 0, x: 0, y: 1, z: 0 },
      'swap-xy',
    )
    expect(halfTurnY.x).toBeCloseTo(0)
    expect(halfTurnY.y).toBeCloseTo(0)
    expect(halfTurnY.z).toBeCloseTo(-Math.SQRT1_2)
    expect(halfTurnY.w).toBeCloseTo(-Math.SQRT1_2)
  })

  it('rejects invalid quaternions and distinguishes stream gaps from stale frames', () => {
    expect(() => toThreeQuaternion({ w: 0, x: 0, y: 0, z: 0 })).toThrow(RangeError)
    expect(sequenceDelta(10, 13)).toBe(3)
    expect(sequenceDelta(13, 13)).toBeNull()
    expect(sequenceDelta(0xffff_ffff, 0)).toBe(1)
  })
})
