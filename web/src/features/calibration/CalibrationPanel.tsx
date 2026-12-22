import { useState } from 'react'
import { useConnectionSnapshot } from '../../hooks/useDeviceSnapshots'
import type { DeviceClient } from '../../services/device-client'
import type { CalibrationState } from '../../types/protocol'

function stateLabel(state: CalibrationState | undefined): string {
  switch (state) {
    case 'running':
      return 'IN PROGRESS'
    case 'accepted':
      return 'ACCEPTED'
    case 'rejected':
      return 'REJECTED'
    default:
      return 'READY'
  }
}

export function CalibrationPanel({ client }: { client: DeviceClient }) {
  const connection = useConnectionSnapshot(client)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const calibration = connection.deviceStatus?.gyro_calibration
  const isRunning = calibration?.status === 'running'
  const progress =
    calibration && calibration.target_samples > 0
      ? Math.min(100, (calibration.samples / calibration.target_samples) * 100)
      : 0

  async function perform(action: () => Promise<void>, successMessage: string) {
    setActionError(null)
    setNotice(null)
    try {
      await action()
      setNotice(successMessage)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Device action failed')
    }
  }

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">SENSOR SETUP / 02</p>
          <h1>Calibration</h1>
          <p className="subtle">Gyroscope zero-rate bias is estimated while the device is stationary.</p>
        </div>
      </div>

      {actionError && <div className="notice notice-danger" role="alert">{actionError}</div>}
      {notice && <div className="notice notice-success" role="status">{notice}</div>}

      <section className="panel workflow-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">GYROSCOPE BIAS</p>
            <h2>Stationary calibration</h2>
          </div>
          <span className={`state-pill ${calibration?.status ?? 'idle'}`}>
            {stateLabel(calibration?.status)}
          </span>
        </div>
        <ol className="procedure-list">
          <li>Place the sensor on a stable, vibration-free surface.</li>
          <li>Keep the board completely still for the five-second sample window.</li>
          <li>Wait for the result. A rejected run leaves the previous valid calibration in use.</li>
        </ol>
        {calibration === null && (
          <p className="notice notice-warning">
            This firmware does not expose calibration progress yet. Update the device firmware to enable the guided workflow.
          </p>
        )}
        {calibration && (
          <>
            <div className="progress-summary">
              <div className="progress-track" aria-label="Calibration progress">
                <span style={{ width: `${progress}%` }} />
              </div>
              <span>{calibration.samples} / {calibration.target_samples} samples</span>
            </div>
            {calibration.status === 'accepted' && calibration.gyro_bias_dps && (
              <div className="bias-result">
                <strong>Accepted bias</strong>
                <span>X {calibration.gyro_bias_dps.x.toFixed(3)} °/s</span>
                <span>Y {calibration.gyro_bias_dps.y.toFixed(3)} °/s</span>
                <span>Z {calibration.gyro_bias_dps.z.toFixed(3)} °/s</span>
              </div>
            )}
            {calibration.status === 'rejected' && (
              <p className="notice notice-warning">
                The sample failed the firmware's stationary-motion heuristic. Keep the previous calibration and try again with less movement.
              </p>
            )}
          </>
        )}
        <div className="action-row">
          <button
            className="button button-primary"
            disabled={isRunning || connection.api !== 'reachable' || calibration === null}
            onClick={() => void perform(() => client.startGyroCalibration(), 'Calibration started. Keep the board still.')}
          >
            Start gyro calibration
          </button>
          <button
            className="button button-secondary"
            disabled={!isRunning}
            onClick={() => void perform(() => client.cancelGyroCalibration(), 'Calibration cancelled; the prior valid result remains active.')}
          >
            Cancel
          </button>
          <button
            className="button button-quiet"
            disabled={connection.api !== 'reachable' || isRunning}
            onClick={() => void perform(() => client.resetCalibration(), 'Calibration reset requested.')}
          >
            Reset to defaults
          </button>
        </div>
        <p className="footnote">
          The current firmware uses project heuristics for acceptance (mean bias and per-axis noise), not certified calibration limits.
        </p>
      </section>

      <section className="panel limitation-panel">
        <p className="eyebrow">NOT AVAILABLE YET</p>
        <h2>Accelerometer six-position calibration</h2>
        <p>
          The firmware endpoint is not implemented. This UI does not claim to calibrate accelerometer offsets or scale until the six-face capture procedure and validation are available.
        </p>
      </section>
    </div>
  )
}
