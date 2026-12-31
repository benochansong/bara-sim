import { useState } from 'react'
import { Download } from 'lucide-react'
import { useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { traceCSV } from '../../core/dynamics/transient'
import { fmt, peak, Plot, Cards, type View } from './common'
export function Transient({ c, r }: View) {
  const t = useT(),
    [mode, select] = useState(0),
    [key, channel] = useState<'x' | 'v' | 'a' | 'spring'>('x')
  const m = r.modal[Math.min(mode, r.modal.length - 1)],
    n = c.stages.length
  const h = 182 / n,
    dx = 70 / peak(m.shape)
  const channels = {
    x: [t('Displacement', '변위'), 'mm'],
    v: [t('Velocity', '속도'), 'm/s'],
    a: [t('Acceleration', '가속도'), 'm/s²'],
    spring: [t('Spring force', '탄성력'), 'N'],
  }
  return (
    <>
      <Cards
        items={[
          [t('First mode', '1차 모드'), fmt(r.modal[0].hz) + ' Hz'],
          [t('Peak |x|', '최대 |x|'), fmt(peak(r.x) * 1000) + ' mm'],
          [t('Peak |a|', '최대 |a|'), fmt(peak(r.a)) + ' m/s²'],
          [t('Energy residual', '에너지 잔차'), r.error.toExponential(1) + ' J'],
        ]}
      />
      <div className="dy-split">
        <div className="dy-box">
          <h3>
            {t('Mode shape', '모드 형상')} · {fmt(m.hz)} Hz
          </h3>
          <svg className="dy-mode" viewBox="0 0 320 240">
            <path d="M160 14V210 M40 209H280" stroke="#627f9a" strokeDasharray="5 4" />
            <path d="M40 212H280" stroke="#45617f" strokeWidth="6" />
            {m.shape.map((p, i) => {
              const y = 208 - (i + 1) * h,
                x = 160 + p * dx,
                base = 160 + (m.shape[i - 1] ?? 0) * dx
              return (
                <g key={i}>
                  <path
                    d={
                      'M' +
                      (base - 20) +
                      ' ' +
                      (y + h) +
                      'L' +
                      (x - 20) +
                      ' ' +
                      y +
                      'M' +
                      (base + 20) +
                      ' ' +
                      (y + h) +
                      'L' +
                      (x + 20) +
                      ' ' +
                      y
                    }
                    stroke="#43d7b0"
                    strokeWidth="3"
                  />
                  <rect
                    x="130"
                    y={y - 9}
                    width="60"
                    height="18"
                    rx="3"
                    fill="none"
                    stroke="#4a698a"
                    strokeDasharray="3 3"
                  />
                  <rect
                    x={x - 30}
                    y={y - 10}
                    width="60"
                    height="20"
                    rx="4"
                    fill="#1a4571"
                    stroke="#57baff"
                  />
                  <text x={x} y={y + 5} textAnchor="middle">
                    m{i + 1}
                  </text>
                  <text x="270" y={y + 5}>
                    {fmt(p / peak(m.shape), 2)}
                  </text>
                </g>
              )
            })}
          </svg>
          <small>{t('Normalized · dashed outline at rest', '최대값 정규화 · 점선은 초기 위치')}</small>
        </div>
        <div className="dy-box">
          <h3>{t('Natural frequencies', '고유주파수')}</h3>
          <small>{t('Mode / frequency / effective mass', '모드 / 주파수 / 유효질량비')}</small>
          {r.modal.map((a, i) => (
            <button className="dy-eigen" key={i} aria-pressed={m === a} onClick={() => select(i)}>
              #{i + 1}
              <b>{fmt(a.hz)} Hz</b>
              <span>{fmt(a.fraction * 100, 2)} %</span>
            </button>
          ))}
          <div className="dy-note">
            {t('Initial / work / dissipated / final', '초기 / 외력 일 / 소산 / 최종')} · J<br />
            {[r.initial, r.work, r.loss, r.final].map((v) => fmt(v, 5)).join(' / ')}
          </div>
        </div>
      </div>
      <div className="dy-box">
        <div className="dy-row">
          <h3>
            m{c.sensor + 1} · {t('Response', '시간 응답')}
          </h3>
          {Object.entries(channels).map(([k, [label]]) => (
            <button key={k} aria-pressed={k === key} onClick={() => channel(k as typeof key)}>
              {label}
            </button>
          ))}
          <button onClick={() => download('response.csv', traceCSV(r))}>
            <Download />
            CSV
          </button>
        </div>
        <Plot
          xs={r.time}
          ys={key === 'x' ? r.x.map((v) => v * 1000) : r[key]}
          xUnit="s"
          yUnit={channels[key][1]}
        />
      </div>
    </>
  )
}
