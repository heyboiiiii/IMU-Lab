import { useEffect, useState } from 'react'
import { useConnectionSnapshot } from './hooks/useDeviceSnapshots'
import { CalibrationPanel } from './features/calibration/CalibrationPanel'
import { LiveDashboard } from './features/dashboard/LiveDashboard'
import { SessionsPanel } from './features/sessions/SessionsPanel'
import { TestLaboratory } from './features/tests/TestLaboratory'
import { DeviceClient } from './services/device-client'
import './App.css'

type View = 'dashboard' | 'calibration' | 'tests' | 'sessions'

const navigation: Array<{ id: View; label: string; number: string }> = [
  { id: 'dashboard', label: 'Live monitor', number: '01' },
  { id: 'calibration', label: 'Calibration', number: '02' },
  { id: 'tests', label: 'Test laboratory', number: '03' },
  { id: 'sessions', label: 'Sessions', number: '04' },
]

function connectionLabel(api: string, websocket: string): string {
  if (api === 'unreachable') return 'DEVICE OFFLINE'
  if (api !== 'reachable') return 'CHECKING DEVICE'
  if (websocket !== 'connected') return 'STREAM RECONNECTING'
  return 'DEVICE ONLINE'
}

function App() {
  const [client] = useState(() => new DeviceClient())
  const [activeView, setActiveView] = useState<View>('dashboard')
  const connection = useConnectionSnapshot(client)
  const sensor = connection.deviceStatus?.sensor_detected
  const statusClass =
    connection.api === 'reachable' && connection.websocket === 'connected'
      ? 'online'
      : connection.api === 'unreachable'
        ? 'offline'
        : 'pending'

  useEffect(() => {
    client.start()
    return () => client.stop()
  }, [client])

  return (
    <div className="app-shell min-h-screen">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="IMU Lab home">
          <span className="brand-mark"><span /></span>
          <span className="brand-name">IMU<span>LAB</span></span>
        </a>
        <div className="device-summary">
          <p className="eyebrow">BENCH DEVICE</p>
          <strong>MPU6050</strong>
          <span>ESP32 · LOCAL AP</span>
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeView === item.id ? 'active' : ''}`}
              onClick={() => setActiveView(item.id)}
              aria-current={activeView === item.id ? 'page' : undefined}
            >
              <span className="nav-number">{item.number}</span>
              <span>{item.label}</span>
              {item.id === 'dashboard' && <span className="nav-live-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p className="eyebrow">MEASUREMENT NOTE</p>
          <p>6-axis IMU<br />No absolute heading or position</p>
          <span className="firmware-tag">WEB · PROTOCOL V1</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>IMU LAB</span><b>/</b><strong>{navigation.find((item) => item.id === activeView)?.label.toUpperCase()}</strong>
          </div>
          <div className="topbar-status">
            <span className={`connection-pill ${statusClass}`}>
              <i />{connectionLabel(connection.api, connection.websocket)}
            </span>
            <span className={`sensor-state ${sensor === true ? 'detected' : sensor === false ? 'missing' : ''}`}>
              <i />{sensor === true ? 'SENSOR DETECTED' : sensor === false ? 'SENSOR MISSING' : 'SENSOR UNKNOWN'}
            </span>
          </div>
        </header>

        <div className="content-wrap">
          {activeView === 'dashboard' && (
            <LiveDashboard client={client} />
          )}
          {activeView === 'calibration' && (
            <CalibrationPanel client={client} />
          )}
          {activeView === 'tests' && (
            <TestLaboratory client={client} />
          )}
          <div hidden={activeView !== 'sessions'}>
            <SessionsPanel client={client} isActive={activeView === 'sessions'} />
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
