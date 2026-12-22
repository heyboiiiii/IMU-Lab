import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { TelemetryChart } from '../../components/TelemetryChart'
import { useConnectionSnapshot } from '../../hooks/useDeviceSnapshots'
import {
  createSessionMetadata,
  MAX_SESSION_SAMPLES,
  sessionToCsv,
  sessionToJson,
  type MeasurementSession,
  type SessionMetadata,
} from '../../lib/recording'
import type { DeviceClient } from '../../services/device-client'
import type { Telemetry } from '../../types/protocol'

const MAX_SAVED_SESSIONS = 3
const ReplayOrientationScene = lazy(() =>
  import('../../components/OrientationScene').then((module) => ({
    default: module.OrientationScene,
  })),
)

interface ActiveRecording {
  metadata: SessionMetadata
  samples: Telemetry[]
  initialDroppedMessages: number
  lastSequence: number | null
}

function download(filename: string, contents: string, contentType: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type: contentType }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

function safeFilename(timestamp: string): string {
  return timestamp.replaceAll(/[:.]/g, '-')
}

export function SessionsPanel({ client, isActive }: { client: DeviceClient; isActive: boolean }) {
  const connection = useConnectionSnapshot(client)
  const activeRecording = useRef<ActiveRecording | null>(null)
  const [recording, setRecording] = useState(false)
  const [sampleCount, setSampleCount] = useState(0)
  const [sessions, setSessions] = useState<MeasurementSession[]>([])
  const [replaySession, setReplaySession] = useState<MeasurementSession | null>(null)
  const [replayIndex, setReplayIndex] = useState(0)
  const [replayPlaying, setReplayPlaying] = useState(false)
  const replayIndexRef = useRef(0)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const finishRecording = useCallback((limitReached = false) => {
    const active = activeRecording.current
    if (active === null) return
    active.metadata.ended_at = new Date().toISOString()
    const connection = client.getConnectionSnapshot()
    active.metadata.web_message_gaps = connection.messageSequenceSupported
      ? connection.droppedMessages - active.initialDroppedMessages
      : null
    const finished: MeasurementSession = {
      metadata: { ...active.metadata },
      samples: [...active.samples],
    }
    activeRecording.current = null
    setRecording(false)
    setSampleCount(finished.samples.length)
    setSessions((existing) => [finished, ...existing].slice(0, MAX_SAVED_SESSIONS))
    setMessage(
      limitReached
        ? `Recording stopped at the ${MAX_SESSION_SAMPLES.toLocaleString()}-sample memory limit.`
        : 'Recording saved in this browser session.',
    )
  }, [client])

  useEffect(
    () =>
      client.subscribeTelemetry(() => {
        const active = activeRecording.current
        const current = client.getTelemetrySnapshot()
        if (active === null || current === null || active.lastSequence === current.sequence) return
        active.samples.push(current)
        active.lastSequence = current.sequence
        if (active.samples.length >= MAX_SESSION_SAMPLES) finishRecording(true)
      }),
    [client, finishRecording],
  )

  useEffect(() => {
    if (!recording) return
    const timer = window.setInterval(() => {
      setSampleCount(activeRecording.current?.samples.length ?? 0)
    }, 500)
    return () => window.clearInterval(timer)
  }, [recording])

  useEffect(() => {
    if (replaySession === null || !replayPlaying) return
    const lastIndex = Math.max(0, replaySession.samples.length - 1)
    const rate = Math.max(1, replaySession.metadata.config.telemetry_rate_hz)
    const timer = window.setInterval(() => {
      const nextIndex = Math.min(replayIndexRef.current + 1, lastIndex)
      replayIndexRef.current = nextIndex
      setReplayIndex(nextIndex)
      if (nextIndex >= lastIndex) setReplayPlaying(false)
    }, 1_000 / rate)
    return () => window.clearInterval(timer)
  }, [replayPlaying, replaySession])

  async function startRecording() {
    setError(null)
    setMessage(null)
    if (connection.deviceStatus === null || client.getTelemetrySnapshot() === null) {
      setError('Wait for the device status and a valid telemetry sample before recording.')
      return
    }
    try {
      const config = await client.getDeviceConfig()
      activeRecording.current = {
        metadata: createSessionMetadata(connection.deviceStatus, config),
        samples: [],
        initialDroppedMessages: client.getConnectionSnapshot().droppedMessages,
        lastSequence: null,
      }
      setSampleCount(0)
      setRecording(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load recording metadata.')
    }
  }

  function selectReplayIndex(index: number) {
    replayIndexRef.current = index
    setReplayIndex(index)
  }

  const replaySample = replaySession?.samples[replayIndex] ?? null
  const replayDuration =
    replaySession && replaySession.samples.length > 1
      ? (replaySession.samples.at(-1)!.timestamp_us -
          replaySession.samples[0].timestamp_us) /
        1_000_000
      : 1

  return (
    <div className="page-stack">
      <div className="page-intro">
        <div>
          <p className="eyebrow">CAPTURE & EXPORT / 04</p>
          <h1>Sessions</h1>
          <p className="subtle">Record validated telemetry in browser memory and export the original device samples.</p>
        </div>
      </div>

      {message && <div className="notice notice-success" role="status">{message}</div>}
      {error && <div className="notice notice-danger" role="alert">{error}</div>}

      <section className="panel workflow-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">IN-MEMORY RECORDING</p>
            <h2>{recording ? 'Recording telemetry' : 'Ready to capture'}</h2>
          </div>
          <span className={`state-pill ${recording ? 'running' : 'idle'}`}>
            {recording ? 'RECORDING' : 'STOPPED'}
          </span>
        </div>
        <p className="subtle">
          {sampleCount.toLocaleString()} / {MAX_SESSION_SAMPLES.toLocaleString()} samples · at most {MAX_SAVED_SESSIONS} completed sessions retained in this page.
        </p>
        <div className="progress-track session-progress" aria-label="Recording memory use">
          <span style={{ width: `${Math.min(100, (sampleCount / MAX_SESSION_SAMPLES) * 100)}%` }} />
        </div>
        <div className="action-row">
          {!recording ? (
            <button className="button button-primary" disabled={connection.api !== 'reachable'} onClick={() => void startRecording()}>
              Start recording
            </button>
          ) : (
            <button className="button button-secondary" onClick={() => finishRecording()}>
              Stop and save
            </button>
          )}
        </div>
        <p className="footnote">
          Samples stay in memory only and are cleared when the page is reloaded. Dropped WebSocket frames are counted separately from sensor samples.
        </p>
      </section>

      <div className="section-heading">
        <div>
          <p className="eyebrow">RECORDED DATA</p>
          <h2>Saved in this page</h2>
        </div>
        <span className="subtle">{sessions.length} / {MAX_SAVED_SESSIONS} sessions</span>
      </div>
      {replaySession && (
        <section className="panel replay-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">RECORDED DATA · NOT LIVE</p>
              <h2>Session replay</h2>
            </div>
            <button
              className="button button-quiet"
              onClick={() => {
                setReplayPlaying(false)
                setReplaySession(null)
              }}
            >
              Close replay
            </button>
          </div>
          <div className="replay-controls">
            <button
              className="button button-secondary"
              disabled={replaySession.samples.length < 2}
              onClick={() => {
                if (replayIndex >= replaySession.samples.length - 1) selectReplayIndex(0)
                setReplayPlaying((playing) => !playing)
              }}
            >
              {replayPlaying ? 'Pause' : 'Play'}
            </button>
            <label className="replay-scrubber">
              <span>Sample {replayIndex + 1} / {replaySession.samples.length}</span>
              <input
                type="range"
                min={0}
                max={Math.max(0, replaySession.samples.length - 1)}
                value={replayIndex}
                aria-label="Seek recorded session sample"
                onChange={(event) => {
                  setReplayPlaying(false)
                  selectReplayIndex(Number(event.target.value))
                }}
              />
            </label>
            <span className="subtle">{replayDuration.toFixed(2)} s recorded</span>
          </div>
          <div className="replay-grid">
            <div>
              {isActive && (
                <Suspense fallback={<div className="scene-loading replay-scene">Loading recorded orientation…</div>}>
                  <ReplayOrientationScene telemetry={replaySample} />
                </Suspense>
              )}
              <p className="footnote">The model follows the selected stored sample; it is not connected to the live stream.</p>
            </div>
            <div className="replay-charts">
              <TelemetryChart
                client={client}
                samples={replaySession.samples}
                title="Recorded acceleration"
                unit="g"
                field="accel_g"
                windowSeconds={replayDuration}
              />
              <TelemetryChart
                client={client}
                samples={replaySession.samples}
                title="Recorded angular velocity"
                unit="°/s"
                field="gyro_dps"
                windowSeconds={replayDuration}
              />
            </div>
          </div>
        </section>
      )}
      {sessions.length === 0 ? (
        <section className="panel empty-state">
          <p>No completed sessions yet.</p>
        </section>
      ) : (
        <div className="session-list">
          {sessions.map((session, index) => {
            const filename = `imu-session-${safeFilename(session.metadata.started_at)}`
            return (
              <section className="panel session-card" key={`${session.metadata.started_at}-${index}`}>
                <div>
                  <p className="eyebrow">FIRMWARE {session.metadata.firmware_version} · PROTOCOL {session.metadata.protocol_version}</p>
                  <h3>{new Date(session.metadata.started_at).toLocaleString()}</h3>
                  <p className="subtle">
                    {session.samples.length.toLocaleString()} samples · {session.metadata.config.sample_rate_hz} Hz configured · {session.metadata.config.accel_range} · {session.metadata.config.gyro_range}
                  </p>
                  <p className="footnote">
                    {session.metadata.web_message_gaps === null ? 'WebSocket gap counter unavailable' : `${session.metadata.web_message_gaps} WebSocket gap(s)`} · gyro calibration {session.metadata.calibrated_at_start ? 'applied' : 'not applied'}
                  </p>
                </div>
                <div className="action-row">
                  <button
                    className="button button-quiet"
                    onClick={() => {
                      setReplaySession(session)
                      selectReplayIndex(0)
                      setReplayPlaying(false)
                    }}
                  >
                    Replay
                  </button>
                  <button
                    className="button button-secondary"
                    onClick={() => download(`${filename}.csv`, sessionToCsv(session), 'text/csv;charset=utf-8')}
                  >
                    Export CSV
                  </button>
                  <button
                    className="button button-quiet"
                    onClick={() => download(`${filename}.json`, sessionToJson(session), 'application/json;charset=utf-8')}
                  >
                    Export JSON
                  </button>
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
