import { useEffect, useRef, useState } from 'react'
import { useConnectionSnapshot, useTelemetrySnapshot } from '../../hooks/useDeviceSnapshots'
import { calculateStatistics } from '../../lib/statistics'
import type { DeviceClient } from '../../services/device-client'
import type { Telemetry, Vector3 } from '../../types/protocol'

const TEST_DURATION_MS = 10_000

function axisStats(samples: Telemetry[], field: 'accel_g' | 'gyro_dps', axis: keyof Vector3) {
  return calculateStatistics(samples.map((sample) => sample[field][axis]))
}

export function TestLaboratory({ client }: { client: DeviceClient }) {
  const telemetry = useTelemetrySnapshot(client)
  const connection = useConnectionSnapshot(client)
  const [running, setRunning] = useState(false)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [result, setResult] = useState<Telemetry[] | null>(null)
  const [runError, setRunError] = useState<string | null>(null)
  const samples = useRef<Telemetry[]>([])
  const startedAt = useRef<number | null>(null)

  useEffect(() => {
    if (!running || telemetry === null) return
    const last = samples.current.at(-1)
    if (last?.sequence !== telemetry.sequence) samples.current.push(telemetry)
  }, [running, telemetry])

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => {
      if (startedAt.current === null) return
      const remaining = Math.max(0, TEST_DURATION_MS - (Date.now() - startedAt.current))
      setRemainingSeconds(Math.ceil(remaining / 1_000))
      if (remaining === 0) {
        setResult([...samples.current])
        setRunning(false)
      }
    }, 200)
    return () => window.clearInterval(timer)
  }, [running])

  function startStationaryTest() {
    if (telemetry === null) {
      setRunError('Wait for live telemetry before starting a test.')
      return
    }
    samples.current = []
    setResult(null)
    setRunError(null)
    startedAt.current = Date.now()
    setRemainingSeconds(TEST_DURATION_MS / 1_000)
    setRunning(true)
  }

  const gyro = telemetry?.gyro_dps
  const sampleCount = result?.length ?? 0
  const elapsedSeconds =
    result && result.length > 1
      ? (result.at(-1)!.timestamp_us - result[0].timestamp_us) / 1_000_000
      : 0
  const hasSamples = result !== null && result.length > 0

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">BENCH PROCEDURES / 03</p>
          <h1>Test laboratory</h1>
          <p className="subtle">Capture descriptive measurements; no universal pass/fail thresholds are assumed.</p>
        </div>
      </div>

      {runError && <div className="notice notice-warning" role="alert">{runError}</div>}

      <section className="panel workflow-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">10-SECOND CAPTURE</p>
            <h2>Stationary noise test</h2>
          </div>
          <span className={`state-pill ${running ? 'running' : result ? 'accepted' : 'idle'}`}>
            {running ? 'CAPTURING' : result ? 'COMPLETE' : 'NOT RUN'}
          </span>
        </div>
        <p className="subtle">
          Place the device on a stable surface and avoid vibration. Statistics describe only the WebSocket samples received by this browser.
        </p>
        <div className="action-row">
          <button className="button button-primary" disabled={running} onClick={startStationaryTest}>
            {running ? `Collecting · ${remainingSeconds}s` : 'Run stationary test'}
          </button>
          {running && (
            <button className="button button-secondary" onClick={() => setRunning(false)}>
              Cancel capture
            </button>
          )}
        </div>
        {result !== null && (
          <div className="test-result">
            {!hasSamples ? (
              <p className="notice notice-warning">
                No valid telemetry samples arrived during the capture. No quality verdict was assigned.
              </p>
            ) : (
              <>
                <p className="footnote">
                  {sampleCount} received samples · {elapsedSeconds.toFixed(2)} s · descriptive statistics only
                </p>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr><th>Channel</th><th>Axis</th><th>Mean</th><th>Std dev</th><th>Min</th><th>Max</th><th>Unit</th></tr>
                    </thead>
                    <tbody>
                      {(['accel_g', 'gyro_dps'] as const).flatMap((field) =>
                        (['x', 'y', 'z'] as const).map((axis) => {
                          const stats = axisStats(result, field, axis)
                          return (
                            <tr key={`${field}-${axis}`}>
                              <td>{field === 'accel_g' ? 'Acceleration' : 'Angular velocity'}</td>
                              <td>{axis.toUpperCase()}</td>
                              <td>{stats?.mean.toFixed(4) ?? '--'}</td>
                              <td>{stats?.standardDeviation.toFixed(4) ?? '--'}</td>
                              <td>{stats?.minimum.toFixed(4) ?? '--'}</td>
                              <td>{stats?.maximum.toFixed(4) ?? '--'}</td>
                              <td>{field === 'accel_g' ? 'g' : '°/s'}</td>
                            </tr>
                          )
                        }),
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      <div className="test-grid">
        <section className="panel">
          <p className="eyebrow">AXIS RESPONSE</p>
          <h2>Live gyro channels</h2>
          <p className="subtle">Rotate the board around one marked axis. Compare signs and cross-axis response; this is qualitative without a reference turntable.</p>
          <div className="axis-response">
            {(['x', 'y', 'z'] as const).map((axis) => (
              <div key={axis} className="axis-response-row">
                <span><i className={`axis-${axis}`} />{axis.toUpperCase()}</span>
                <strong>{gyro ? `${gyro[axis].toFixed(2)} °/s` : '-- °/s'}</strong>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <p className="eyebrow">PIPELINE HEALTH</p>
          <h2>Sampling & communication</h2>
          <p className="subtle">WebSocket loss is tracked independently from firmware I²C errors and missed deadlines.</p>
          <div className="diagnostic-grid compact">
            <div><span className="metric-label">Received rate</span><strong>{connection.telemetryRateHz.toFixed(1)} msg/s</strong></div>
            <div><span className="metric-label">Network gaps</span><strong>{connection.messageSequenceSupported ? connection.droppedMessages : 'N/A'}</strong></div>
            <div><span className="metric-label">Firmware I²C errors</span><strong>{connection.deviceStatus?.i2c_error_count ?? '--'}</strong></div>
            <div><span className="metric-label">Missed deadlines</span><strong>{connection.deviceStatus?.missed_deadline_count ?? '--'}</strong></div>
          </div>
          <p className="footnote">Firmware sample sequence gaps are expected because the sensor is sampled faster than telemetry is sent. Only outgoing stream sequence gaps count as dropped WebSocket messages.</p>
        </section>
      </div>

      <section className="panel limitation-panel">
        <p className="eyebrow">NOT IMPLEMENTED</p>
        <h2>Six-position accelerometer procedure</h2>
        <p>
          This test requires firmware support for six-face capture, offset/scale calculation, and validation. No accelerometer calibration result is fabricated in the browser.
        </p>
      </section>
    </div>
  )
}
