import { useEffect, useRef, useState } from 'preact/hooks'
import uPlot from 'uplot'
import { gold } from './format'

/** Bars above zero and below it are separate series, so that each has its own colour. */
const rows = (days: number[], values: number[], bars?: boolean): uPlot.AlignedData => bars ? [days, values.map(v => (v >= 0 ? v : null)), values.map(v => (v < 0 ? v : null))] : [days, values]

interface Props { label: string; days: number[]; values: number[]; bars?: boolean; height?: number }

/** One series over days. The exact value under the pointer is shown above the plot. */
export function Chart({ label, days, values, bars, height = 170 }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const plot = useRef<uPlot | null>(null)
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const el = box.current!
    const css = getComputedStyle(document.documentElement)
    const ink = css.getPropertyValue('--dim').trim(), line = css.getPropertyValue('--series').trim(), grid = css.getPropertyValue('--line').trim()
    const axis = { stroke: ink, grid: { stroke: grid, width: 1 }, ticks: { show: false }, font: `14px ${css.getPropertyValue('--body').trim()}` }
    const u = new uPlot({
      width: el.clientWidth || 400, height, legend: { show: false }, padding: [10, 12, 0, 0],
      scales: { x: { time: false, range: bars ? (_u, a, b) => [a - 0.6, b + 0.6] : undefined }, y: { range: (_u, a, b) => bars ? [Math.min(0, a) * 1.1, Math.max(1, b) * 1.1] : [a * 0.92, b * 1.08 + 1] } },
      axes: [{ ...axis, size: 26, grid: { show: false }, incrs: [1, 2, 5, 10, 20, 50, 100], values: (_u, v) => v.map(x => (Number.isInteger(x) ? String(x) : '')) }, { ...axis, size: 56, values: (_u, v) => v.map(x => gold(x)) }],
      series: [{}, ...(bars ? ['--pos', '--neg'].map(v => { const c = css.getPropertyValue(v).trim(); return { stroke: c, fill: c, paths: uPlot.paths.bars!({ size: [0.7, 22], radius: 0.15 }), points: { show: false } } }) : [{ stroke: line, width: 2, points: { show: false } }])],
      cursor: { y: false, drag: { x: false, y: false }, points: { show: !bars, size: 8 } },
      hooks: { setCursor: [x => setAt(x.cursor.idx ?? null)] },
    }, rows(days, values, bars), el)
    plot.current = u
    const watch = new ResizeObserver(() => { if (el.clientWidth) u.setSize({ width: el.clientWidth, height }) })
    watch.observe(el)
    return () => { watch.disconnect(); u.destroy() }
  }, [bars, height])
  const key = `${days.length}:${days[0]}:${values.at(-1)}:${label}`
  useEffect(() => { plot.current?.setData(rows(days, values, bars)) }, [key])
  const i = at !== null && at < values.length ? at : values.length - 1
  return (
    <figure class="chart">
      <figcaption>{label} <span>{values.length ? <>Day {days[i]}: <b class={bars ? (values[i] < 0 ? 'neg' : 'pos') : ''}>{gold(values[i])}</b></> : 'No data yet'}</span></figcaption>
      <div ref={box} role="img" aria-label={`${label}, latest ${gold(values.at(-1) ?? 0)}`} />
    </figure>
  )
}
