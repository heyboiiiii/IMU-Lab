import { describe, expect, it } from 'vitest'
import { sessionToCsv, sessionToJson, type MeasurementSession } from './recording'

const session: MeasurementSession = {
  metadata: {
    schema_version: 1,
    protocol_version: 1,
    firmware_version: '0.1.0',
    started_at: '2026-12-20T12:00:00.000Z',
    ended_at: '2026-12-20T12:00:01.000Z',
    config: {
      protocol_version: 1,
      sample_rate_hz: 100,
      telemetry_rate_hz: 40,
      accel_range: '+/-2g',
      gyro_range: '+/-250dps',
      i2c_frequency_hz: 400000,
    },
    calibrated_at_start: true,
    web_message_gaps: 2,
  },
  samples: [
    {
      protocol_version: 1,
      type: 'telemetry',
      sequence: 10,
      message_sequence: 4,
      timestamp_us: 999,
      sample_rate_hz: 100,
      accel_g: { x: 0.1, y: 0.2, z: 0.9 },
      gyro_dps: { x: 1, y: 2, z: 3 },
      temperature_c: 26,
      orientation: {
        quaternion: { w: 1, x: 0, y: 0, z: 0 },
        euler_deg: { roll: 0, pitch: 0, yaw: 0 },
      },
      quality: {
        sensor_ok: true,
        calibrated: true,
        yaw_drift_warning: true,
        i2c_error_count: 0,
        missed_deadline_count: 0,
      },
    },
  ],
}

describe('session export', () => {
  it('exports explicit unit columns, metadata, and sample data', () => {
    const csv = sessionToCsv(session)
    expect(csv.split('\r\n')[0]).toContain('accel_x_g')
    expect(csv.split('\r\n')[0]).toContain('gyro_x_dps')
    expect(csv).toContain('0.1,0.2,0.9')
    expect(csv).toContain('0.1.0')
    expect(JSON.parse(sessionToJson(session))).toMatchObject({
      metadata: { web_message_gaps: 2 },
      samples: [{ timestamp_us: 999 }],
    })
  })
})
