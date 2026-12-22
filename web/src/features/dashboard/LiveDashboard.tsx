import { lazy, Suspense, useEffect, useState } from 'react'
import { TelemetryChart } from '../../components/TelemetryChart'
import { useConnectionSnapshot, useTelemetrySnapshot } from '../../hooks/useDeviceSnapshots'
import type { OrientationMapping } from '../../lib/orientation'
import type { DeviceClient } from '../../services/device-client'
import type { Vector3 } from '../../types/protocol'

const OrientationScene = lazy(() =>
  import('../../components/OrientationScene').then((module) => ({
    default: module.OrientationScene,
  })),
)

const orientationMappingLabels: Record<OrientationMapping, string> = {
  sensor: '',
  'correct-x-axis': 'X-axis',
  'correct-y-axis': 'Y-axis',
  'correct-z-axis': 'Z-axis',
}

function value(value: number | undefined, digits = 2): string {
  return value === undefined ? '--' : value.toFixed(digits)
}

function VectorReadout({
  label,
  vector,
  unit,
}: {
  label: string
  vector?: Vector3
  unit: string
}) {
  return (
    <div className="vector-readout">
      <span className="readout-label">{label}</span>
      <div className="vector-values">
        <span><i className="axis-x" />{value(vector?.x)} <small>{unit}</small></span>
        <span><i className="axis-y" />{value(vector?.y)} <small>{unit}</small></span>
        <span><i className="axis-z" />{value(vector?.z)} <small>{unit}</small></span>
      </div>
    </div>
  )
}

function Metric({
  label,
  valueText,
  unit,
  accent,
}: {
  label: string
  valueText: string
  unit: string
  accent?: string
}) {
  return (
    <div className="metric">
      <span className="metric-label">{label}</span>
      <strong style={accent ? { color: accent } : undefined}>{valueText}</strong>
      <span className="metric-unit">{unit}</span>
    </div>
  )
}

export function LiveDashboard({ client }: { client: DeviceClient }) {
  const telemetry = useTelemetrySnapshot(client)
  const connection = useConnectionSnapshot(client)
  const [windowSeconds, setWindowSeconds] = useState(30)
  const [orientationMapping, setOrientationMapping] = useState<OrientationMapping>('sensor')
  const [resetState, setResetState] = useState<'idle' | 'done' | 'error'>('idle')
  const [now, setNow] = useState(0)

  useEffect(() => {
    const updateTime = () => setNow(Date.now())
    updateTime()
    const timer = window.setInterval(updateTime, 500)
    return () => window.clearInterval(timer)
  }, [])

  async function resetOrientation() {
    setResetState('idle')
    try {
      await client.resetOrientation()
      setResetState('done')
      window.setTimeout(() => setResetState('idle'), 2_500)
    } catch {
      setResetState('error')
    }
  }

  const status = connection.deviceStatus
  const isStale =
    connection.lastTelemetryAt !== null && now - connection.lastTelemetryAt > 2_000

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">INSTRUMENT PANEL / 01</p>
          <h1>Live monitor</h1>
          <p className="subtle">Real-time measurements from the MPU6050. Sensor sampling is independent of this display.</p>
        </div>
        <button className="button button-secondary" onClick={() => void resetOrientation()}>
          Reset orientation
        </button>
      </div>

      {connection.api === 'unreachable' && (
        <div className="notice notice-danger" role="status">
          Device API is unreachable. The page can remain open while the ESP32 reconnects.
        </div>
      )}
      {status?.sensor_detected === false && (
        <div className="notice notice-danger" role="alert">
          MPU6050 is not detected. Check sensor power, I2C wiring, address, and firmware diagnostics.
        </div>
      )}
      {isStale && (
        <div className="notice notice-warning" role="status">
          Telemetry is stale. No valid WebSocket measurement has arrived recently.
        </div>
      )}
      {connection.invalidMessages > 0 && (
        <div className="notice notice-warning" role="status">
          {connection.invalidMessages} malformed or unsupported message(s) were rejected.
          {connection.error ? ` Latest: ${connection.error}` : ''}
        </div>
      )}

      <div className="orientation-grid">
        <section className="panel orientation-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">SENSOR BODY → WORLD</p>
              <h2>Orientation</h2>
            </div>
            <div className="orientation-toolbar">
              <div className="axis-correction-controls" role="group" aria-label="3D axis correction">
                {(['x', 'y', 'z'] as const).map((axis) => {
                  const correction = `correct-${axis}-axis` as const
                  const active = orientationMapping === correction
                  return (
                    <button
                      key={axis}
                      type="button"
                      className="button button-quiet axis-mapping-toggle"
                      aria-label={`Correct ${axis.toUpperCase()}-axis mapping in the 3D view`}
                      aria-pressed={active}
                      title={`Apply or remove the ${axis.toUpperCase()}-axis view correction.`}
                      onClick={() =>
                        setOrientationMapping(active ? 'sensor' : correction)
                      }
                    >
                      {axis.toUpperCase()}{active ? ' ON' : ''}
                    </button>
                  )
                })}
              </div>
              <span className={`live-indicator ${telemetry ? 'is-live' : ''}`}>
                <i />{telemetry ? 'LIVE' : 'WAITING'}
              </span>
            </div>
          </div>
          <Suspense fallback={<div className="scene-loading">Loading local 3D renderer…</div>}>
            <OrientationScene telemetry={telemetry} mapping={orientationMapping} />
          </Suspense>
          <div className="scene-footer">
            <div className="axis-legend">
              <span><i className="axis-x" />BODY X</span>
              <span><i className="axis-y" />BODY Y</span>
              <span><i className="axis-z" />BODY Z</span>
              <span><i className="world-axis" />WORLD FRAME</span>
            </div>
            <p>
              Quaternion drives the model; display interpolation does not alter recorded samples.
              {orientationMapping !== 'sensor' &&
                ` ${orientationMappingLabels[orientationMapping]} view correction is active; sensor data and recorded samples are unchanged.`}
            </p>
          </div>
        </section>

        <section className="panel attitude-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">FILTERED ATTITUDE</p>
              <h2>Euler display</h2>
            </div>
            <span className="unit-tag">DEGREES</span>
          </div>
          <div className="attitude-values">
            <Metric label="ROLL" valueText={value(telemetry?.orientation.euler_deg.roll, 1)} unit="°" accent="#ff6b73" />
            <Metric label="PITCH" valueText={value(telemetry?.orientation.euler_deg.pitch, 1)} unit="°" accent="#8ad56f" />
            <Metric label="YAW · DRIFTS" valueText={value(telemetry?.orientation.euler_deg.yaw, 1)} unit="°" accent="#63b3ff" />
          </div>
          <div className="limitation-note">
            <span className="note-mark">!</span>
            <p>Yaw is a relative estimate and will drift. The MPU6050 has no magnetometer; absolute position is not available.</p>
          </div>
          <div className="attitude-meta">
            <Metric label="DEVICE SAMPLE RATE" valueText={value(connection.config?.sample_rate_hz, 0)} unit="Hz configured" />
            <Metric label="RECEIVED STREAM" valueText={value(connection.telemetryRateHz, 0)} unit="msg/s measured" />
          </div>
          {resetState !== 'idle' && (
            <p className={resetState === 'done' ? 'inline-success' : 'inline-error'} role="status">
              {resetState === 'done' ? 'Reset request accepted.' : 'Could not reset orientation.'}
            </p>
          )}
        </section>
      </div>

      <section className="panel measurement-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">MEASUREMENTS</p>
            <h2>Latest sample</h2>
          </div>
          <span className="sample-stamp">
            {telemetry ? `SEQ ${telemetry.sequence} · ${telemetry.timestamp_us.toLocaleString()} μs` : 'No sample received'}
          </span>
        </div>
        <div className="measurement-grid">
          <VectorReadout label="ACCELERATION" vector={telemetry?.accel_g} unit="g" />
          <VectorReadout label="ANGULAR VELOCITY" vector={telemetry?.gyro_dps} unit="°/s" />
          <Metric label="TEMPERATURE" valueText={value(telemetry?.temperature_c, 1)} unit="°C" />
          <Metric label="CALIBRATION" valueText={status?.calibrated ? 'APPLIED' : 'NOT SET'} unit="gyro bias" />
        </div>
      </section>

      <div className="section-heading">
        <div>
          <p className="eyebrow">TIME SERIES</p>
          <h2>Recent telemetry</h2>
        </div>
        <label className="select-control">
          Window
          <select
            value={windowSeconds}
            onChange={(event) => setWindowSeconds(Number(event.target.value))}
          >
            <option value={15}>15 seconds</option>
            <option value={30}>30 seconds</option>
            <option value={60}>60 seconds</option>
          </select>
        </label>
      </div>
      <div className="chart-grid">
        <TelemetryChart client={client} title="Acceleration" unit="g" field="accel_g" windowSeconds={windowSeconds} />
        <TelemetryChart client={client} title="Angular velocity" unit="°/s" field="gyro_dps" windowSeconds={windowSeconds} />
      </div>

      <section className="panel diagnostics-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">DEVICE DIAGNOSTICS</p>
            <h2>Data quality</h2>
          </div>
          <span className="subtle">Firmware counters are not network-drop counts.</span>
        </div>
        <div className="diagnostic-grid">
          <Metric label="I²C ERRORS" valueText={String(status?.i2c_error_count ?? '--')} unit="sensor reads" />
          <Metric label="MISSED DEADLINES" valueText={String(status?.missed_deadline_count ?? '--')} unit="firmware" />
          <Metric label="WEBSOCKET GAPS" valueText={connection.messageSequenceSupported ? String(connection.droppedMessages) : 'N/A'} unit="stream frames" />
          <Metric label="INVALID FRAMES" valueText={String(connection.invalidMessages)} unit="rejected" />
        </div>
      </section>
    </div>
  )
}
