import { afterEach, describe, expect, it, vi } from 'vitest'
import { DeviceClient } from './device-client'

const statusResponse = {
  protocol_version: 1,
  firmware_version: '0.1.0',
  sensor_detected: true,
  calibrated: false,
  sequence: 100,
  i2c_error_count: 0,
  missed_deadline_count: 0,
  websocket_clients: 1,
}

const configResponse = {
  protocol_version: 1,
  sample_rate_hz: 100,
  telemetry_rate_hz: 40,
  accel_range: '+/-2g',
  gyro_range: '+/-250dps',
  i2c_frequency_hz: 400000,
}

const telemetry = (sampleSequence: number, messageSequence: number) =>
  JSON.stringify({
    protocol_version: 1,
    type: 'telemetry',
    sequence: sampleSequence,
    message_sequence: messageSequence,
    timestamp_us: sampleSequence * 10_000,
    sample_rate_hz: 100,
    accel_g: { x: 0, y: 0, z: 1 },
    gyro_dps: { x: 0, y: 0, z: 0 },
    temperature_c: 25,
    orientation: {
      quaternion: { w: 1, x: 0, y: 0, z: 0 },
      euler_deg: { roll: 0, pitch: 0, yaw: 0 },
    },
    quality: {
      sensor_ok: true,
      calibrated: false,
      yaw_drift_warning: true,
      i2c_error_count: 0,
      missed_deadline_count: 0,
    },
  })

class MockWebSocket {
  static instances: MockWebSocket[] = []
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  readonly url: string

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
  }

  close() {
    this.onclose?.(new CloseEvent('close'))
  }

  open() {
    this.onopen?.(new Event('open'))
  }

  sendMessage(data: string) {
    this.onmessage?.({ data } as MessageEvent)
  }
}

function installNetworkMocks() {
  MockWebSocket.instances = []
  vi.stubGlobal('WebSocket', MockWebSocket)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const body = String(input).endsWith('/api/config') ? configResponse : statusResponse
      return {
        ok: true,
        status: 200,
        json: async () => body,
      } as Response
    }),
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('device connection lifecycle', () => {
  it('reconnects after a closed socket with a bounded delay', async () => {
    vi.useFakeTimers()
    installNetworkMocks()
    const client = new DeviceClient()
    client.start()
    expect(MockWebSocket.instances).toHaveLength(1)

    MockWebSocket.instances[0].open()
    MockWebSocket.instances[0].close()
    await vi.advanceTimersByTimeAsync(499)
    expect(MockWebSocket.instances).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(MockWebSocket.instances).toHaveLength(2)
    expect(MockWebSocket.instances[1].url).toBe('ws://localhost:3000/ws')
    client.stop()
  })

  it('counts gaps in outgoing frames, not downsampled sensor sample numbers', () => {
    installNetworkMocks()
    const client = new DeviceClient()
    client.start()
    const socket = MockWebSocket.instances[0]
    socket.sendMessage(telemetry(100, 50))
    socket.sendMessage(telemetry(103, 51))
    expect(client.getConnectionSnapshot().droppedMessages).toBe(0)

    socket.sendMessage(telemetry(106, 53))
    expect(client.getConnectionSnapshot().droppedMessages).toBe(1)
    expect(client.getTelemetrySnapshot()?.sequence).toBe(106)
    client.stop()
  })
})
