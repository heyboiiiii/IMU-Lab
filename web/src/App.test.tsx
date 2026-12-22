import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('./services/device-client', () => ({
  DeviceClient: class {
    readonly connectionSnapshot = {
      api: 'reachable',
      websocket: 'connected',
      deviceStatus: null,
      config: null,
      lastTelemetryAt: null,
      telemetryRateHz: 0,
      droppedMessages: 0,
      messageSequenceSupported: false,
      invalidMessages: 0,
      error: null,
    }
    readonly getConnectionSnapshot = () => this.connectionSnapshot
    readonly getTelemetrySnapshot = () => null
    readonly subscribeConnection = () => () => {}
    readonly subscribeTelemetry = () => () => {}
    start() {}
    stop() {}
  },
}))

vi.mock('./features/dashboard/LiveDashboard', () => ({
  LiveDashboard: () => <h1>Live monitor view</h1>,
}))
vi.mock('./features/calibration/CalibrationPanel', () => ({
  CalibrationPanel: () => <h1>Calibration view</h1>,
}))
vi.mock('./features/tests/TestLaboratory', () => ({
  TestLaboratory: () => <h1>Test laboratory view</h1>,
}))
vi.mock('./features/sessions/SessionsPanel', () => ({
  SessionsPanel: () => <h1>Sessions view</h1>,
}))

afterEach(cleanup)

describe('dashboard navigation', () => {
  it('switches feature views using accessible navigation buttons', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Live monitor view' })).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /Calibration/ }))
    expect(screen.getByRole('heading', { name: 'Calibration view' })).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /Test laboratory/ }))
    expect(screen.getByRole('heading', { name: 'Test laboratory view' })).toBeDefined()
  })
})
