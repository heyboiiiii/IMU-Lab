import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiveDashboard } from './LiveDashboard'
import type { DeviceClient } from '../../services/device-client'

vi.mock('../../hooks/useDeviceSnapshots', () => ({
  useConnectionSnapshot: () => ({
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
  }),
  useTelemetrySnapshot: () => null,
}))

vi.mock('../../components/TelemetryChart', () => ({
  TelemetryChart: () => <div />,
}))

vi.mock('../../components/OrientationScene', () => ({
  OrientationScene: () => <div />,
}))

afterEach(cleanup)

describe('live dashboard orientation mapping control', () => {
  it('toggles the accessible Y-axis correction without enabling it by default', () => {
    render(<LiveDashboard client={{} as DeviceClient} />)

    const toggle = screen.getByRole('button', { name: 'Correct Y-axis mapping in the 3D view' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/Y-axis view correction is active/)).toBeNull()

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Y-axis view correction is active/)).toBeDefined()

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/Y-axis view correction is active/)).toBeNull()
  })
})
