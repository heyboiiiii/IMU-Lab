import { parseDeviceConfig, parseDeviceStatus, parseTelemetry } from '../lib/protocol'
import { sequenceDelta } from '../lib/orientation'
import type { DeviceConfig, DeviceStatus, Telemetry } from '../types/protocol'

export type ApiState = 'checking' | 'reachable' | 'unreachable'
export type WebSocketState = 'connecting' | 'connected' | 'reconnecting' | 'closed'

export interface ConnectionSnapshot {
  api: ApiState
  websocket: WebSocketState
  deviceStatus: DeviceStatus | null
  config: DeviceConfig | null
  lastTelemetryAt: number | null
  telemetryRateHz: number
  droppedMessages: number
  messageSequenceSupported: boolean
  invalidMessages: number
  error: string | null
}

const HISTORY_CAPACITY = 2_400
const MAX_RECONNECT_DELAY_MS = 30_000

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected device communication error'
}

export class DeviceClient {
  private running = false
  private socket: WebSocket | null = null
  private statusTimer: number | null = null
  private reconnectTimer: number | null = null
  private reconnectAttempts = 0
  private lastSampleSequence: number | null = null
  private lastMessageSequence: number | null = null
  private readonly receivedAt: number[] = []
  private readonly history: Array<Telemetry | undefined> = new Array(HISTORY_CAPACITY)
  private historyStart = 0
  private historyLength = 0
  private connection: ConnectionSnapshot = {
    api: 'checking',
    websocket: 'connecting',
    deviceStatus: null,
    config: null,
    lastTelemetryAt: null,
    telemetryRateHz: 0,
    droppedMessages: 0,
    messageSequenceSupported: false,
    invalidMessages: 0,
    error: null,
  }
  private telemetry: Telemetry | null = null
  private readonly connectionListeners = new Set<() => void>()
  private readonly telemetryListeners = new Set<() => void>()

  readonly getConnectionSnapshot = (): ConnectionSnapshot => this.connection
  readonly getTelemetrySnapshot = (): Telemetry | null => this.telemetry

  readonly subscribeConnection = (listener: () => void): (() => void) => {
    this.connectionListeners.add(listener)
    return () => this.connectionListeners.delete(listener)
  }

  readonly subscribeTelemetry = (listener: () => void): (() => void) => {
    this.telemetryListeners.add(listener)
    return () => this.telemetryListeners.delete(listener)
  }

  start(): void {
    if (this.running) return
    this.running = true
    void this.refreshStatus()
    this.statusTimer = window.setInterval(() => void this.refreshStatus(), 2_000)
    this.connectWebSocket()
  }

  stop(): void {
    if (!this.running) return
    this.running = false
    if (this.statusTimer !== null) window.clearInterval(this.statusTimer)
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer)
    this.statusTimer = null
    this.reconnectTimer = null
    if (this.socket !== null) {
      this.socket.onopen = null
      this.socket.onmessage = null
      this.socket.onerror = null
      this.socket.onclose = null
      this.socket.close()
      this.socket = null
    }
    this.updateConnection({ websocket: 'closed' })
  }

  getHistory(): Telemetry[] {
    const result: Telemetry[] = []
    for (let offset = 0; offset < this.historyLength; offset += 1) {
      const index = (this.historyStart + offset) % HISTORY_CAPACITY
      const sample = this.history[index]
      if (sample !== undefined) result.push(sample)
    }
    return result
  }

  async getDeviceConfig(): Promise<DeviceConfig> {
    const response = await fetch('/api/config', { cache: 'no-store' })
    const body: unknown = await response.json()
    if (!response.ok) {
      throw new Error(this.apiError(body, response.status))
    }
    return parseDeviceConfig(body)
  }

  async resetOrientation(): Promise<void> {
    await this.postAction('/api/orientation/reset')
  }

  async startGyroCalibration(): Promise<void> {
    await this.postAction('/api/calibration/gyro')
  }

  async cancelGyroCalibration(): Promise<void> {
    await this.postAction('/api/calibration/gyro/cancel')
  }

  async resetCalibration(): Promise<void> {
    await this.postAction('/api/calibration/reset')
  }

  private async postAction(path: string): Promise<void> {
    const response = await fetch(path, { method: 'POST' })
    const body: unknown = await response.json()
    if (!response.ok) {
      throw new Error(this.apiError(body, response.status))
    }
  }

  private apiError(body: unknown, status: number): string {
    if (typeof body === 'object' && body !== null && 'error' in body) {
      const error = body.error
      if (typeof error === 'string') return error.replaceAll('_', ' ')
    }
    if (typeof body === 'object' && body !== null && 'reason' in body) {
      const reason = body.reason
      if (typeof reason === 'string') return reason
    }
    return `Device request failed (${status})`
  }

  private async refreshStatus(): Promise<void> {
    try {
      const [statusResponse, configResponse] = await Promise.all([
        fetch('/api/status', { cache: 'no-store' }),
        this.connection.config === null
          ? fetch('/api/config', { cache: 'no-store' })
          : Promise.resolve(null),
      ])
      if (!statusResponse.ok) {
        throw new Error(`Status request failed (${statusResponse.status})`)
      }
      const status = parseDeviceStatus((await statusResponse.json()) as unknown)
      const configResponseBody =
        configResponse === null
          ? null
          : configResponse.ok
            ? parseDeviceConfig((await configResponse.json()) as unknown)
            : null
      if (configResponse !== null && !configResponse.ok) {
        throw new Error(`Configuration request failed (${configResponse.status})`)
      }
      this.updateConnection({
        api: 'reachable',
        deviceStatus: status,
        ...(configResponseBody === null ? {} : { config: configResponseBody }),
        error: null,
      })
    } catch (error) {
      if (!this.running) return
      this.updateConnection({ api: 'unreachable', error: errorMessage(error) })
    }
  }

  private connectWebSocket(): void {
    if (!this.running) return
    this.updateConnection({
      websocket: this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting',
    })
    const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(`${scheme}//${window.location.host}/ws`)
    this.socket = socket

    socket.onopen = () => {
      this.reconnectAttempts = 0
      this.updateConnection({ websocket: 'connected', error: null })
    }
    socket.onmessage = (event: MessageEvent<unknown>) => this.handleMessage(event.data)
    socket.onerror = () => {
      this.updateConnection({ error: 'WebSocket transport error' })
    }
    socket.onclose = () => {
      if (this.socket === socket) this.socket = null
      if (!this.running) return
      this.updateConnection({ websocket: 'reconnecting' })
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect(): void {
    if (!this.running || this.reconnectTimer !== null) return
    const delay = Math.min(500 * 2 ** this.reconnectAttempts, MAX_RECONNECT_DELAY_MS)
    this.reconnectAttempts += 1
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      this.connectWebSocket()
    }, delay)
  }

  private handleMessage(data: unknown): void {
    try {
      if (typeof data !== 'string') {
        throw new Error('WebSocket sent a non-text frame')
      }
      const message: unknown = JSON.parse(data)
      const telemetry = parseTelemetry(message)

      if (this.lastSampleSequence !== null) {
        const sampleDelta = sequenceDelta(this.lastSampleSequence, telemetry.sequence)
        if (sampleDelta === null) return
      }
      if (telemetry.message_sequence !== undefined && this.lastMessageSequence !== null) {
        const messageDelta = sequenceDelta(this.lastMessageSequence, telemetry.message_sequence)
        if (messageDelta === null) return
        if (messageDelta > 1) {
          this.updateConnection({
            droppedMessages: this.connection.droppedMessages + messageDelta - 1,
          })
        }
      }
      this.lastSampleSequence = telemetry.sequence
      if (telemetry.message_sequence !== undefined) {
        this.lastMessageSequence = telemetry.message_sequence
      }

      const now = Date.now()
      this.receivedAt.push(now)
      while (this.receivedAt.length > 0 && this.receivedAt[0] < now - 2_000) {
        this.receivedAt.shift()
      }
      this.telemetry = telemetry
      this.history[(this.historyStart + this.historyLength) % HISTORY_CAPACITY] = telemetry
      if (this.historyLength < HISTORY_CAPACITY) {
        this.historyLength += 1
      } else {
        this.historyStart = (this.historyStart + 1) % HISTORY_CAPACITY
      }
      this.updateConnection({
        lastTelemetryAt: now,
        telemetryRateHz: this.receivedAt.length / 2,
        messageSequenceSupported: telemetry.message_sequence !== undefined,
      })
      for (const listener of this.telemetryListeners) listener()
    } catch (error) {
      this.updateConnection({
        invalidMessages: this.connection.invalidMessages + 1,
        error: errorMessage(error),
      })
    }
  }

  private updateConnection(patch: Partial<ConnectionSnapshot>): void {
    this.connection = { ...this.connection, ...patch }
    for (const listener of this.connectionListeners) listener()
  }
}
