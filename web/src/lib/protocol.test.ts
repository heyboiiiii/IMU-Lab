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

  it('preserves the neutral pose and maps each corrected rotation axis', () => {
    const identity = { w: 1, x: 0, y: 0, z: 0 }
    for (const mapping of ['correct-x-axis', 'correct-y-axis', 'correct-z-axis'] as const) {
      expect(toThreeQuaternion(identity, mapping)).toEqual({ x: 0, y: 0, z: 0, w: 1 })
    }

    const halfTurn = Math.SQRT1_2

    const quarterTurnX = toThreeQuaternion(
      { w: halfTurn, x: halfTurn, y: 0, z: 0 },
      'correct-y-axis',
    )
    expect(quarterTurnX.x).toBeCloseTo(0)
    expect(quarterTurnX.y).toBeCloseTo(halfTurn)
    expect(quarterTurnX.z).toBeCloseTo(0)
    expect(quarterTurnX.w).toBeCloseTo(halfTurn)

    const quarterTurnY = toThreeQuaternion(
      { w: halfTurn, x: 0, y: halfTurn, z: 0 },
      'correct-x-axis',
    )
    expect(quarterTurnY.x).toBeCloseTo(halfTurn)
    expect(quarterTurnY.y).toBeCloseTo(0)
    expect(quarterTurnY.z).toBeCloseTo(0)
    expect(quarterTurnY.w).toBeCloseTo(halfTurn)

    const quarterTurnZ = toThreeQuaternion(
      { w: halfTurn, x: 0, y: halfTurn, z: 0 },
      'correct-z-axis',
    )
    expect(quarterTurnZ.x).toBeCloseTo(0)
    expect(quarterTurnZ.y).toBeCloseTo(0)
    expect(quarterTurnZ.z).toBeCloseTo(halfTurn)
    expect(quarterTurnZ.w).toBeCloseTo(halfTurn)
  })

  it('rejects invalid quaternions and distinguishes stream gaps from stale frames', () => {
    expect(() => toThreeQuaternion({ w: 0, x: 0, y: 0, z: 0 })).toThrow(RangeError)
    expect(sequenceDelta(10, 13)).toBe(3)
    expect(sequenceDelta(13, 13)).toBeNull()
    expect(sequenceDelta(0xffff_ffff, 0)).toBe(1)
  })
})
