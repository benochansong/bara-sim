import { useState } from 'react'
import { useT } from '../../stores/editor'
import type { Model } from '../../core/dynamics/model'
import type { Response } from '../../core/dynamics/transient'
export type Inputs = { c: Model; change: (p: Partial<Model>) => void }
export type View = Inputs & { r: Response; show: (index: number) => void }
export const fmt = (v: number, d = 3) =>
  Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 10 ** -d)
    ? v.toExponential(2)
    : Number(v.toFixed(d)).toString()
export const peak = (v: number[]) => Math.max(...v.map(Math.abs))
export function Num({
  label,
  value,
  onValue,
  min,
  max,
}: {
  label: string
  value: number
  onValue: (x: number) => void
  min: number
  max: number
}) {
  const t = useT(),
    [error, warn] = useState(false)
  return (
    <label>
      <span>{label}</span>
      <input
        type="number"
        aria-label={label}
        key={value}
        min={min}
        max={max}
        step="any"
        defaultValue={value}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const v = e.target.valueAsNumber,
            valid = v >= min && v <= max
          warn(!valid)
          if (!valid) e.target.value = String(value)
          else if (value !== v) onValue(v)
        }}
      />
      {error && (
        <small role="alert">
          {t('Restored. Range', '복원됨. 범위')} {min} – {max}
        </small>
      )}
    </label>
  )
}
export function Cards({ items }: { items: [string, string][] }) {
  return (
    <div className="dy-cards">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  )
}
export function Plot({
  xs,
  ys,
  xUnit,
  yUnit,
  second,
}: {
  xs: number[]
  ys: number[]
  xUnit: string
  yUnit: string
  second?: number[]
}) {
  const [cursor, move] = useState(0),
    n = xs.length,
    i = Math.min(n - 1, cursor)
  const left = xs[0],
    range = xs[n - 1] - left || 1
  const extrema = (fn: (a: number, b: number) => number) => {
    const first = ys.reduce((a, b) => fn(a, b))
    return second?.reduce((a, b) => fn(a, b), first) ?? first
  }
  const high = extrema(Math.max),
    low = extrema(Math.min),
    pad = (high - low || Math.abs(high) || 1) * 0.1
  const x = (j: number) => 86 + ((xs[j] - left) * 686) / range,
    y = (v: number) => 18 + ((high + pad - v) * 208) / (high - low + 2 * pad)
  // Keep both extrema of every display bucket in their original order.
  function path(values: number[]) {
    const step = Math.ceil(n / 800),
      points: string[] = []
    for (let a = 0; a < n; a += step) {
      let min = a,
        max = a
      for (let j = a + 1; j < Math.min(n, a + step); j++) {
        if (values[j] < values[min]) min = j
        if (values[j] > values[max]) max = j
      }
      for (const k of min === max ? [min] : [Math.min(min, max), Math.max(min, max)])
        points.push(x(k).toFixed(2) + ',' + y(values[k]).toFixed(2))
    }
    return points.join(' ')
  }
  return (
    <div className="dy-chart">
      <div className="dy-read">
        <span>
          {fmt(xs[i], 5)} {xUnit}
        </span>
        <b>
          ● {fmt(ys[i], 5)} {yUnit}
        </b>
        {second && (
          <strong>
            ● {fmt(second[i], 5)} {yUnit}
          </strong>
        )}
      </div>
      <svg
        viewBox="0 0 810 266"
        onPointerMove={(e) => {
          const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            e.currentTarget.getScreenCTM()!.inverse(),
          )
          const v = left + ((pt.x - 86) * range) / 686
          let a = 0,
            b = n - 1
          while (a < b) {
            const m = (a + b) >> 1
            if (xs[m] < v) a = m + 1
            else b = m
          }
          move(a > 0 && v - xs[a - 1] < xs[a] - v ? a - 1 : a)
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((u) => (
          <g key={u}>
            <path
              d={'M86 ' + (18 + 208 * u) + 'H772 M' + (86 + 686 * u) + ' 18V226'}
              stroke="#26384e"
              strokeDasharray="4 4"
            />
            <text textAnchor="end" x="78" y={23 + u * 208}>
              {fmt(high + pad - u * (high - low + 2 * pad))}
            </text>
            <text textAnchor="middle" x={86 + 686 * u} y="249">
              {fmt(left + range * u)}
            </text>
          </g>
        ))}
        <polyline fill="none" stroke="#49d8bc" strokeWidth="2" points={path(ys)} />
        {second && (
          <polyline
            fill="none"
            stroke="#ffb75c"
            strokeWidth="2"
            strokeDasharray="5 3"
            points={path(second)}
          />
        )}
        <path d={'M' + x(i) + ' 18V226'} stroke="#7eb5e7" />
        <circle cx={x(i)} cy={y(ys[i])} r="4" fill="#66f7d2" />
      </svg>
      <input
        type="range"
        aria-label={xUnit}
        min="0"
        max={n - 1}
        value={i}
        onChange={(e) => move(+e.target.value)}
      />
    </div>
  )
}
