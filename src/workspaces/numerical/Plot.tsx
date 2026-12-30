import { useState } from 'react'
import type { Result } from '../../core/numerical/catalog'
import { useT } from '../../stores/editor'
export const fmt = (x: number) => Number(x.toPrecision(6)).toString()
const palette = ['#46ddcc', '#6fafff', '#ffbd70', '#cd97ff', '#ee779a', '#93d677', '#e5e87c']
type Rows = number[][]
function MapView({ rows, mode }: { rows: Rows; mode: string }) {
  const n = rows.length,
    m = rows[0].length,
    a = rows.flat(),
    lo = Math.min(...a),
    hi = Math.max(...a),
    project = (i: number, j: number) => {
      const h = (rows[i][j] - lo) / (hi - lo || 1)
      return [(j / m - i / n) * 265 + 350, (j / m + i / n) * 98 + 128 - 110 * h].join(',')
    }
  return (
    <svg viewBox="0 0 700 350" className="graphplot">
      {rows.map((row, i) =>
        row.map((v, j) => {
          const h = (v - lo) / (hi - lo || 1),
            color =
              'hsl(' + (217 - (mode === 'Contour' ? Math.floor(h * 10) / 10 : h) * 182) + ' 78% 54%)',
            title = (
              <title>
                {i + 1},{j + 1} · {v}
              </title>
            )
          return mode === 'Surface' ? (
            i && j ? (
              <polygon
                key={i + ',' + j}
                fill={color}
                stroke={color}
                points={[
                  project(i - 1, j - 1),
                  project(i - 1, j),
                  project(i, j),
                  project(i, j - 1),
                ].join(' ')}
              >
                {title}
              </polygon>
            ) : null
          ) : (
            <rect
              key={i + ',' + j}
              x={38 + (620 * j) / m}
              y={12 + (300 * i) / n}
              width={620 / m}
              height={300 / n}
              fill={v === 0 ? '#142338' : color}
              stroke="#0c1a2933"
            >
              {title}
            </rect>
          )
        }),
      )}
      <text x="38" y="340">
        min {fmt(lo)} · max {fmt(hi)} · {n} × {m}
      </text>
    </svg>
  )
}
function Arrows({ points }: { points: Rows }) {
  const [angle, A] = useState(0.65),
    max = Math.max(...points.map((v) => Math.hypot(...v)), 1)
  return (
    <>
      <svg className="graphplot" viewBox="0 0 700 350">
        {[[max, 0, 0], [0, max, 0], [0, 0, max], ...points].map(([x, y, z = 0], i) => {
          const a = 350 + ((x * Math.cos(angle) - z * Math.sin(angle)) * 155) / max,
            b = 175 - ((y * 0.85 - (x * Math.sin(angle) + z * Math.cos(angle)) * 0.44) * 155) / max
          return (
            <g key={i}>
              <line
                x1={350}
                y1={175}
                x2={a}
                y2={b}
                stroke={i < 3 ? '#51657a' : palette[i - 3]}
                strokeWidth={i < 3 ? 1 : 3}
              />
              <circle cx={a} cy={b} r={4} fill={i < 3 ? '#51657a' : palette[i - 3]} />
              <text x={a + 6} y={b - 5}>
                {['X', 'Y', 'Z', 'A', 'B', 'A+B'][i]}
              </text>
            </g>
          )
        })}
      </svg>
      <input
        type="range"
        min="-3.14"
        max="3.14"
        step=".01"
        value={angle}
        onChange={(e) => A(+e.target.value)}
      />
    </>
  )
}
export function Plot({ results, kind }: { results: Result[]; kind: string }) {
  const t = useT(),
    [zoom, Z] = useState(1),
    [pan, P] = useState(0),
    [tip, T] = useState('')
  const first = results[0],
    hist = kind === 'iterative' || kind === 'system'
  if (!first) return null
  if (kind === 'vector' && first.points.length) return <Arrows points={first.points} />
  const lines = results.flatMap((r) => {
    const a = hist ? r.history.map((v, i) => [i, Math.log10(Math.max(v, 1e-16))]) : r.points
    if (!a.length) return []
    return [
      1,
      ...(results.length === 1 && ['ode', 'diff'].includes(kind) && a[0].length === 3 ? [2] : []),
    ].map((i) => ({ name: r.method + (i === 2 ? ' · 2' : ''), data: a.map((p) => [p[0], p[i]]) }))
  })
  const all = lines.flatMap((l) => l.data).filter((p) => Number.isFinite(p[1]))
  if (!all.length) return null
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]),
    min = Math.min(...xs),
    w = Math.max(...xs) - min || 1,
    low = Math.min(...ys),
    height = Math.max(...ys) - low || 1
  const x = (v: number) => 86 + 580 * ((v - min) / w - pan) * zoom,
    y = (v: number) => 302 - (268 * (v - low)) / height
  return (
    <>
      <div className="nrow">
        {lines.map((l, i) => (
          <small key={i} style={{ color: palette[i] }}>
            {l.name}
          </small>
        ))}
        <span className="grow" />
        {hist ? 'log₁₀ ‖r‖' : tip}
        <button onClick={() => Z(Math.min(16, zoom * 2))}>+</button>
        <button
          onClick={() => {
            Z(1)
            P(0)
          }}
        >
          {t('Fit', '맞춤')}
        </button>
      </div>
      <svg
        viewBox="0 0 700 350"
        className="graphplot"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            u = min + w * (pan + (((e.clientX - r.left) / r.width) * 700 - 86) / 580 / zoom)
          const p = all.reduce((a, b) => (Math.abs(a[0] - u) < Math.abs(b[0] - u) ? a : b))
          T(p.map(fmt).join(' · '))
        }}
      >
        <defs>
          <clipPath id="bounds">
            <rect x="85" y="20" width="585" height="296" />
          </clipPath>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <path stroke="#233548" d={'M86 ' + (302 - 67 * i) + 'h580 M' + (86 + 145 * i) + ' 34v268'} />
            <text x="78" y={306 - 67 * i} textAnchor="end">
              {fmt(low + (height * i) / 4)}
            </text>
            <text textAnchor="middle" x={86 + 145 * i} y="330">
              {fmt(min + w * (pan + i / 4 / zoom))}
            </text>
          </g>
        ))}
        <g clipPath="url(#bounds)">
          {lines.map(({ data }, i) => (
            <g key={i}>
              <path
                stroke={palette[i]}
                strokeWidth={2}
                fill="none"
                d={data
                  .map(([a, b], j) =>
                    !Number.isFinite(b)
                      ? ''
                      : (!j ||
                        !Number.isFinite(data[j - 1][1]) ||
                        (kind === 'plot' && Math.abs(data[j - 1][1] - b) > 0.55 * height)
                          ? 'M'
                          : 'L') +
                        x(a) +
                        ' ' +
                        y(b),
                  )
                  .join(' ')}
              />
              {data.length < 60 &&
                data.map(
                  ([u, v], j) =>
                    Number.isFinite(v) && (
                      <circle key={j} cx={x(u)} cy={y(v)} r="3" fill={palette[i]}>
                        <title>
                          {u} · {v}
                        </title>
                      </circle>
                    ),
                )}
            </g>
          ))}
        </g>
      </svg>
      {zoom > 1 && (
        <input
          type="range"
          value={pan}
          min="0"
          max={1 - 1 / zoom}
          step=".001"
          onChange={(e) => P(+e.target.value)}
        />
      )}
    </>
  )
}
export { MapView }
