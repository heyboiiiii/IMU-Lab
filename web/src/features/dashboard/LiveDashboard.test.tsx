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
  it('selects one axis correction at a time and toggles it off', () => {
    render(<LiveDashboard client={{} as DeviceClient} />)

    const xButton = screen.getByRole('button', { name: 'Correct X-axis mapping in the 3D view' })
    const yButton = screen.getByRole('button', { name: 'Correct Y-axis mapping in the 3D view' })
    const zButton = screen.getByRole('button', { name: 'Correct Z-axis mapping in the 3D view' })
    expect(xButton.getAttribute('aria-pressed')).toBe('false')
    expect(yButton.getAttribute('aria-pressed')).toBe('false')
    expect(zButton.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/axis view correction is active/)).toBeNull()

    fireEvent.click(yButton)
    expect(yButton.getAttribute('aria-pressed')).toBe('true')
    expect(xButton.getAttribute('aria-pressed')).toBe('false')
    expect(zButton.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText(/Y-axis view correction is active/)).toBeDefined()

    fireEvent.click(xButton)
    expect(xButton.getAttribute('aria-pressed')).toBe('true')
    expect(yButton.getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByText(/X-axis view correction is active/)).toBeDefined()

    fireEvent.click(xButton)
    expect(xButton.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByText(/axis view correction is active/)).toBeNull()
  })
})
