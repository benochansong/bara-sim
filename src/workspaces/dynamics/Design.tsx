import { useEffect, useRef, useState } from 'react'
import { get, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { candidate, type Candidate } from '../../core/dynamics/design'
import { Cards, fmt, Num, type View } from './common'

function Scatter({
  rows,
  select,
  active,
}: {
  rows: Candidate[]
  select: (n: number) => void
  active: number
}) {
  const points = rows.filter((p) => p.reason !== 'invalid')
  const t = useT()
  if (!points.length)
    return (
      <p role="alert">
        {t(
          'No valid responses. Check damping and parameter limits.',
          '유효한 응답이 없습니다. 감쇠비와 입력 범위를 확인하세요.',
        )}
      </p>
    )
  const min = Math.min(...points.map((p) => p.mass)),
    max = Math.max(...points.map((p) => p.mass)),
    high = Math.max(...points.map((p) => p.peak))
  const x = (m: number) => 90 + (635 * (m - min)) / (max - min || 1),
    y = (v: number) => 211 - (190 * v) / (high || 1)
  return (
    <svg className="dy-mode" viewBox="0 0 800 250">
      {[0, 0.5, 1].map((u) => (
        <g key={u}>
          <path d={'M90 ' + y(high * u) + 'H725'} stroke="#2b4160" strokeDasharray="4 4" />
          <text x="79" y={y(high * u) + 4} textAnchor="end">
            {fmt(high * u)}
          </text>
          <text x={90 + 635 * u} y="239" textAnchor="middle">
            {fmt(min + u * (max - min))} kg
          </text>
        </g>
      ))}
      {points.map((p) => (
        <circle
          key={p.index}
          cx={x(p.mass)}
          cy={y(p.peak)}
          r={p.index === active ? 8 : 5}
          fill={p.front ? '#56e2bc' : p.ok ? '#4499ea' : '#ee8668'}
          stroke={p.index === active ? 'white' : '#0b1728'}
          cursor="pointer"
          onClick={() => select(p.index)}
        >
          <title>
            #{p.index} · {fmt(p.mass)} kg · {fmt(p.peak)} mm
          </title>
        </circle>
      ))}
    </svg>
  )
}
export function Design({ c, show, change }: View) {
  const t = useT(),
    d = c.design,
    h = c.harmonic,
    patch = (p: Partial<typeof d>) => change({ design: { ...d, ...p } })
  const [progress, update] = useState<number>(),
    [rows, receive] = useState<Candidate[]>(),
    [issue, warn] = useState(false),
    [active, select] = useState(0)
  const ref = useRef<Worker | null>(null),
    timer = useRef<number>(0)
  function cancel() {
    ref.current?.terminate()
    ref.current = null
    clearTimeout(timer.current)
  }
  useEffect(() => cancel, [])
  const run = () => {
    cancel()
    update(0)
    warn(false)
    receive(undefined)
    select(0)
    const fail = () => {
      cancel()
      warn(true)
      update(undefined)
    }
    try {
      const worker = new Worker(new URL('../../core/dynamics/design.worker.ts', import.meta.url), {
        type: 'module',
      })
      ref.current = worker
      timer.current = window.setTimeout(fail, 30000)
      worker.onmessage = ({ data }) => {
        if (ref.current !== worker || get().project.dynamics !== c) return
        if (data.rows) {
          cancel()
          receive(data.rows)
          update(undefined)
        } else if (data.issue) fail()
        else update(data.progress)
      }
      worker.onerror = (e) => {
        e.preventDefault()
        if (ref.current === worker) fail()
      }
      worker.postMessage(c)
    } catch {
      fail()
    }
  }
  function num(k: Exclude<keyof typeof d, 'steps'>, label: string, min = 0.1, max = 5) {
    return <Num label={label} value={d[k]} min={min} max={max} onValue={(v) => patch({ [k]: v })} />
  }
  const front = rows?.filter((p) => p.front) ?? []
  const status = (p: Candidate) =>
    p.front
      ? t('Pareto', '비지배')
      : p.ok
        ? t('Feasible', '적합')
        : p.reason === 'limit'
          ? t('Over limit', '상한 초과')
          : p.reason === 'rate'
            ? t('Sample rate', '표본율 부족')
            : t('Invalid', '계산 불가')
  const csv = () =>
    download(
      'study.csv',
      [
        'id,mass_ratio,k_ratio,mass_kg,nominal_mm,worst_mm,worst_m_s2,status,pareto',
        ...(rows ?? []).map((p) =>
          [
            p.index,
            p.massFactor,
            p.stiffnessFactor,
            ...(p.reason === 'invalid' ? ['', '', '', ''] : [p.mass, p.nominal, p.peak, p.acceleration]),
            p.reason || 'feasible',
            p.front,
          ].join(','),
        ),
      ].join('\n'),
    )
  return (
    <>
      <div className="dy-box">
        <h3>
          {t('Design variables', '설계 변수')} · m{c.sensor + 1}, k{c.sensor + 1}
        </h3>
        <small>
          {t('Frequency response settings', '주파수 응답 설정')} · {h.start}–{h.end} Hz ·{' '}
          {h.base ? h.travel + ' mm' : h.amplitude + ' N'} · ζ {c.damping}
        </small>
        <div className="dy-split">
          <div>
            {num('m0', t('Mass × min', '질량 최소 배율'))}
            {num('m1', t('Mass × max', '질량 최대 배율'))}
            {num('limit', t('Max a · m/s²', '가속도 상한 · m/s²'), 0.001, 1e8)}
          </div>
          <div>
            {num('k0', t('Stiffness × min', '강성 최소 배율'))}
            {num('k1', t('Stiffness × max', '강성 최대 배율'))}
            {num('tolerance', t('Stiffness ± %', '강성 공차 ± %'), 0, 50)}
          </div>
        </div>
        <div className="dy-row">
          <label>
            {t('Grid', '격자')}
            <select
              value={d.steps}
              onChange={(e) => patch({ steps: +e.target.value as typeof d.steps })}
            >
              {[3, 5, 9].map((v) => (
                <option value={v} key={v}>
                  {v} × {v}
                </option>
              ))}
            </select>
          </label>
          {progress === undefined ? (
            <button className="dy-action" onClick={run}>
              {t('Explore grid', '설계 탐색 실행')}
            </button>
          ) : (
            <button
              onClick={() => {
                cancel()
                update(undefined)
              }}
            >
              {t('Cancel', '취소')} · {progress}/{d.steps ** 2}
            </button>
          )}
          {rows && <button onClick={csv}>CSV</button>}
        </div>
        {issue && (
          <p role="alert">
            {t(
              'Check ascending ranges and frequency band, or reduce grid size.',
              '배율과 주파수 범위의 상하한을 확인하거나 격자 수를 줄이세요.',
            )}
          </p>
        )}
        <div className="dy-note">
          {t(
            'Minimize total mass and worst sensor displacement across sampled frequencies at nominal and both tolerance limits. No guarantee between samples.',
            '명목 강성과 공차 양 끝에서 주파수별 응답을 구합니다. 총질량과 센서 최대 변위를 최소화하며 표본 사이의 값은 보장하지 않습니다.',
          )}
        </div>
      </div>
      {rows && (
        <>
          <Cards
            items={[
              [t('Candidates', '후보'), String(rows.length)],
              [t('Feasible', '제약 충족'), String(rows.filter((p) => p.ok).length)],
              ['Pareto', String(front.length)],
              [
                t('Min peak', '최소 피크'),
                front.length ? fmt(Math.min(...front.map((p) => p.peak))) + ' mm' : '—',
              ],
            ]}
          />
          <div className="dy-box">
            <h3>{t('Peak motion vs mass', '질량에 따른 최대 변위')} · mm</h3>
            <Scatter rows={rows} active={active} select={select} />
            <small>
              {t(
                'Green · Pareto / Blue · feasible / Orange · excluded',
                '녹색 · 비지배 / 파랑 · 제약 충족 / 주황 · 제외',
              )}
            </small>
            <div className="dy-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      '#',
                      'm ×',
                      'k ×',
                      'kg',
                      t('Nom. mm', '명목 mm'),
                      t('Max mm', '최대 mm'),
                      'm/s²',
                      t('Status', '상태'),
                      '',
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .slice()
                    .sort(
                      (a, b) =>
                        Number(b.index === active) - Number(a.index === active) ||
                        Number(b.front) - Number(a.front) ||
                        a.peak - b.peak,
                    )
                    .map((p) => (
                      <tr key={p.index} className={p.index === active ? 'active' : ''}>
                        <td>{p.index}</td>
                        <td>{fmt(p.massFactor)}</td>
                        <td>{fmt(p.stiffnessFactor)}</td>
                        {[p.mass, p.nominal, p.peak, p.acceleration].map((v, i) => (
                          <td key={i}>{p.reason === 'invalid' ? '—' : fmt(v)}</td>
                        ))}
                        <td>{status(p)}</td>
                        <td>
                          <button
                            disabled={!p.ok}
                            onClick={() => {
                              change({ stages: candidate(c, p).stages })
                              show(0)
                            }}
                          >
                            {t('Apply', '적용')}
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  )
}
