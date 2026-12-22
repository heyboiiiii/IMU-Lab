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
  it('toggles the accessible X/Y mapping without enabling it by default', () => {
    render(<LiveDashboard client={{} as DeviceClient} />)

    const toggle = screen.getByRole('button', { name: 'Swap X and Y axes in the 3D view' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/Active view mapping/)).toBeNull()

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Active view mapping: X\/Y swapped, Z reversed/)).toBeDefined()

    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/Active view mapping/)).toBeNull()
  })
})
