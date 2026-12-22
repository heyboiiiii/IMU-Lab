import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import { useEffect, useRef } from 'react'
import type { DeviceClient } from '../services/device-client'
import type { Telemetry, Vector3 } from '../types/protocol'

interface TelemetryChartProps {
  client: DeviceClient
  samples?: Telemetry[]
  title: string
  unit: string
  field: 'accel_g' | 'gyro_dps'
  windowSeconds: number
}

const axisColors = ['#ff6b73', '#8ad56f', '#63b3ff']

export function TelemetryChart({
  client,
  samples,
  title,
  unit,
  field,
  windowSeconds,
}: TelemetryChartProps) {
  const root = useRef<HTMLDivElement>(null)
  const plot = useRef<uPlot | null>(null)

  useEffect(() => {
    const element = root.current
    if (element === null) return

    const options: uPlot.Options = {
      width: Math.max(element.clientWidth, 240),
      height: 188,
      cursor: { drag: { x: false, y: false } },
      legend: { show: false },
      scales: { x: { time: false } },
      axes: [
        {
          stroke: '#778491',
          grid: { show: false },
          ticks: { show: false },
          values: (_plot, values) => values.map((value) => Number(value).toFixed(1)),
        },
        {
          stroke: '#778491',
          grid: { stroke: '#27333e', width: 1 },
          ticks: { stroke: '#34424e', width: 1 },
        },
      ],
      series: [
        {},
        ...(['X', 'Y', 'Z'] as const).map((label, index) => ({
          label,
          stroke: axisColors[index],
          width: 1.7,
          points: { show: false },
        })),
      ],
    }
    plot.current = new uPlot(options, [[], [], [], []], element)

    const update = () => {
      const source = samples ?? client.getHistory()
      const newest = source.at(-1)?.timestamp_us
      if (newest === undefined) return
      const earliest = newest - windowSeconds * 1_000_000
      const visible = source.filter((sample) => sample.timestamp_us >= earliest)
      const values = (axis: keyof Vector3) =>
        visible.map((sample) => sample[field][axis])
      plot.current?.setData([
        visible.map((sample) => sample.timestamp_us / 1_000_000),
        values('x'),
        values('y'),
        values('z'),
      ])
    }

    if (samples !== undefined) update()
    const timer =
      samples === undefined ? window.setInterval(update, 125) : null
    const resizeObserver = new ResizeObserver(() => {
      if (element.clientWidth > 0) {
        plot.current?.setSize({ width: element.clientWidth, height: 188 })
      }
    })
    resizeObserver.observe(element)

    return () => {
      if (timer !== null) window.clearInterval(timer)
      resizeObserver.disconnect()
      plot.current?.destroy()
      plot.current = null
    }
  }, [client, field, samples, windowSeconds])

  return (
    <section className="panel chart-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">LIVE TRACE</p>
          <h3>{title}</h3>
        </div>
        <span className="unit-tag">{unit}</span>
      </div>
      <div className="axis-legend" aria-label="Axis color legend">
        <span><i className="axis-x" />X</span>
        <span><i className="axis-y" />Y</span>
        <span><i className="axis-z" />Z</span>
      </div>
      <div ref={root} className="chart-root" />
      <div className="chart-axis-caption">DEVICE TIME (s)</div>
    </section>
  )
}
