import { useMemo, useState } from 'react'
import { Crosshair, ChartSpline, MoveRight } from 'lucide-react'
import { useT } from '../../stores/editor'
import { grids, type Settings } from '../../core/electrothermal/model'
import type { Result } from '../../core/electrothermal/engine'
import { fields, labels, fmt, type Field } from './labels'

const ramp = ['#3651a8', '#188adb', '#22c8c4', '#96dc9d', '#ffe16c', '#ff9046', '#ed4946']
function color(u: number) {
  const a = Math.max(0, Math.min(1, u)) * (ramp.length - 1),
    i = Math.min(Math.floor(a), ramp.length - 2)
  return (
    'rgb(' +
    [1, 3, 5]
      .map((j) => {
        const v = parseInt(ramp[i].slice(j, j + 2), 16),
          w = parseInt(ramp[i + 1].slice(j, j + 2), 16)
        return Math.round(v + (w - v) * (a - i))
      })
      .join(',') +
    ')'
  )
}
const ticks = [0, 0.25, 0.5, 0.75, 1]
type Props = { model: Settings; result: Result; selected: number; pick: (i: number) => void }
export function FieldView({ model: c, result: r, selected, pick }: Props) {
  const t = useT(),
    [field, show] = useState<Field>('T'),
    [arrows, toggle] = useState(true)
  const meta = labels(t),
    { unit, scale } = meta[field],
    p = r.field[selected]
  const [nx, ny] = grids[c.resolution],
    h = Math.min(320, (636 * c.width) / c.length),
    w = (h * c.length) / c.width,
    x0 = (740 - w) / 2,
    y0 = 41,
    dx = w / nx,
    dy = h / ny
  const { cells, lo, hi, constant, values } = useMemo(() => {
    const values = r.field.map((a) => a[field] * scale),
      lo = Math.min(...values),
      hi = Math.max(...values)
    const constant = hi - lo < 1e-9 * Math.max(1, Math.abs(hi))
    const cells = r.field.map(({ i, j, J, Jx, Jy }, k) => {
      const x = i * dx,
        y = (ny - j - 1) * dy,
        angle = (-Math.atan2(Jy, Jx) * 180) / Math.PI
      const arrow = arrows && J > 0 && i % Math.ceil(nx / 21) === 1 && j % Math.ceil(ny / 8) === 1
      return (
        <g key={k}>
          <rect
            data-cell={k}
            x={x}
            y={y}
            width={dx}
            height={dy}
            fill={color(constant ? 0.5 : (values[k] - lo) / (hi - lo))}
            shapeRendering="crispEdges"
            onClick={() => pick(k)}
          />
          {arrow && (
            <path
              d="M-7 0H6M2 -3L6 0 2 3"
              transform={
                'translate(' +
                (x + dx / 2) +
                ' ' +
                (y + dy / 2) +
                ') rotate(' +
                angle +
                ') scale(' +
                Math.min(1, dx / 10, dy / 10) +
                ')'
              }
              fill="none"
              strokeWidth="1.6"
              stroke="#071729"
              strokeOpacity=".76"
              pointerEvents="none"
            />
          )}
        </g>
      )
    })
    return { cells, values, hi, lo, constant }
  }, [r, field, scale, arrows, nx, ny, dx, dy, pick])
  return (
    <>
      <div className="et-box et-map">
        <div className="et-fields">
          {fields.map((f) => (
            <button key={f} aria-pressed={field === f} onClick={() => show(f)}>
              {meta[f].label}
            </button>
          ))}
        </div>
        <div className="et-plane">
          <div className="et-legend-head">
            <span>
              {nx} × {ny} · {r.field.length} {t('cells', '셀')}
            </span>
            <button aria-pressed={arrows} onClick={() => toggle(!arrows)}>
              <MoveRight />
              {t('Current vectors', '전류 벡터')}
            </button>
          </div>
          <svg
            className="et-field-svg"
            viewBox={'0 0 740 ' + (h + 89)}
            aria-label={meta[field].label + ' · ' + unit}
          >
            <g transform={'translate(' + x0 + ' ' + y0 + ')'}>
              <path
                stroke="#60748b"
                fill="none"
                d={'M0 -5V-13H' + w + 'V-5 M0 ' + (h + 5) + 'V' + (h + 13) + 'H' + w + 'V' + (h + 5)}
              />
              <text x="0" y="-23" fill="#ffae71">
                + {fmt(r.metrics.volts * 1000)} mV
              </text>
              <text x={w} y="-23" textAnchor="end">
                0 mV
              </text>
              {ticks.map((u) => (
                <g key={u}>
                  <path stroke="#60748b" d={'M' + w * u + ' ' + (h + 13) + 'v5 M-6 ' + h * u + 'h-6'} />
                  <text textAnchor="middle" x={w * u} y={h + 35}>
                    {+(c.length * u).toFixed(2)}
                  </text>
                  {!(h < 130 && (u * 4) % 2) && (
                    <text textAnchor="end" x="-16" y={h * u + 4}>
                      {+(c.width * (1 - u)).toFixed(2)}
                    </text>
                  )}
                </g>
              ))}
              <text x={w + 16} y={h + 35}>
                mm
              </text>
              {cells}
              <g
                transform={'translate(' + (p.i + 0.5) * dx + ' ' + (ny - p.j - 0.5) * dy + ')'}
                pointerEvents="none"
                fill="none"
              >
                <circle r="10" stroke="#08101b" strokeWidth="5" />
                <circle r="10" stroke="#fff" strokeWidth="2.5" />
                <circle r="2.5" fill="#09121d" />
              </g>
            </g>
          </svg>
          <div className="et-scale">
            <b>{unit}</b>
            <span>{fmt(lo, 3)}</span>
            <i
              style={{
                background: constant ? color(0.5) : 'linear-gradient(90deg,' + ramp.join(',') + ')',
              }}
            />
            <span>{fmt(hi, 3)}</span>
          </div>
        </div>
        <div className="et-picks">
          <span>
            <Crosshair />
            {t('Click a cell to probe', '셀을 눌러 측정')}
          </span>
          <button
            onClick={() => {
              pick(r.hottest)
              show('T')
            }}
          >
            {t('Find hottest', '최고 온도 찾기')}
          </button>
          <button
            onClick={() => {
              pick(r.peak)
              show('J')
            }}
          >
            {t('Find peak J', '최대 J 찾기')}
          </button>
        </div>
      </div>
      <Profile values={values} model={c} result={r} selected={selected} unit={unit} pick={pick} />
    </>
  )
}

function Profile({
  values,
  model: c,
  result: r,
  selected,
  unit,
  pick,
}: Props & { values: number[]; unit: string }) {
  const t = useT(),
    [history, tab] = useState(false)
  const [nx] = grids[c.resolution]
  const { max, avg, indices } = useMemo(() => {
    const groups = Array.from({ length: nx }, () => [] as number[])
    r.field.forEach((cell, k) => groups[cell.i].push(k))
    const indices = groups.map((g) => g.reduce((a, b) => (values[a] > values[b] ? a : b)))
    return {
      max: indices.map((i) => values[i]),
      avg: groups.map((g) => g.reduce((sum, i) => sum + values[i], 0) / g.length),
      indices,
    }
  }, [r, nx, values])
  const series = history ? r.history.map((v) => Math.log10(Math.max(1e-12, v))) : max
  const top = Math.max(...series),
    bottom = history ? Math.min(...series) : Math.min(...avg)
  const flat = top - bottom < 1e-9 * Math.max(1, Math.abs(top))
  const span = flat ? Math.max(0.01, Math.abs(top) * 0.02) : top - bottom,
    high = flat ? top + span / 2 : top
  const x = (i: number) => 85 + (626 * (i + 0.5)) / series.length,
    y = (v: number) => 16 + (104 * (high - v)) / span
  const points = (v: number[]) => v.map((n, i) => x(i) + ',' + y(n)).join(' ')
  const i = r.field[selected].i
  return (
    <div className="et-box et-profile">
      <div className="et-fields">
        <ChartSpline />
        <button aria-pressed={!history} onClick={() => tab(false)}>
          {t('Axial profile', '길이 방향 단면')}
        </button>
        <button aria-pressed={history} onClick={() => tab(true)}>
          {t('Convergence', '수렴 이력')}
        </button>
      </div>
      <div className="et-chart-key">
        {history ? (
          <span>log₁₀ max |ΔT| · K · {r.history.at(-1)?.toExponential(2)} K</span>
        ) : (
          <>
            <span>{unit}</span>
            <b>
              ● {t('Maximum', '최대')} {fmt(max[i], 3)}
            </b>
            <strong>
              ● {t('Mean', '평균')} {fmt(avg[i], 3)}
            </strong>
          </>
        )}
      </div>
      <svg viewBox="0 0 740 154">
        {[0, 0.5, 1].map((u) => (
          <g key={u}>
            <path stroke="#26364d" strokeDasharray="4 4" d={'M85 ' + (16 + u * 104) + 'H711'} />
            <text textAnchor="end" x="76" y={21 + u * 104}>
              {fmt(high - u * span, history ? 1 : 3)}
            </text>
          </g>
        ))}
        <text x="85" y="143">
          {history ? '1' : '0'}
        </text>
        <text x="711" y="143" textAnchor="end">
          {history ? r.history.length : c.length}
        </text>
        <text x="398" y="143" textAnchor="middle">
          {history ? t('Iteration', '반복 횟수') : 'x · mm'}
        </text>
        <polyline fill="none" stroke="#ffb564" strokeWidth="2.5" points={points(series)} />
        {history ? (
          <circle r="4" fill="#ffb564" cx={x(series.length - 1)} cy={y(series[series.length - 1])} />
        ) : (
          <>
            <polyline fill="none" stroke="#51bffc" strokeWidth="2" points={points(avg)} />
            <path stroke="#d3e7ff" strokeDasharray="3 3" d={'M' + x(i) + ' 16V120'} />
            <circle r="4" fill="#fcb663" cx={x(i)} cy={y(max[i])} />
            {indices.map((k, j) => (
              <rect
                key={j}
                fill="transparent"
                cursor="crosshair"
                x={85 + (j * 626) / nx}
                y="10"
                width={626 / nx}
                height="115"
                onClick={() => pick(k)}
              />
            ))}
          </>
        )}
      </svg>
    </div>
  )
}
