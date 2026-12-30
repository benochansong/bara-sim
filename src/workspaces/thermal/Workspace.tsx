import { useEffect, useRef, useState } from 'react'
import { Thermometer, Play } from 'lucide-react'
import { get, set, edit, go, useEditor, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { preset, type Config } from '../../core/thermal/model'
import type { Result } from '../../core/thermal/engine'
import { preset as bar } from '../../core/fem/model'
import { Data, Chart, fmt } from '../../components/Readings'
import '../fem/style.css'
const kinds = ['Cavity', 'Plate', 'Wall', 'Cooling', 'Exchanger'] as const
const units: Record<string, string> = {
  hot: '°C',
  cold: '°C',
  initial: '°C',
  L: 'm',
  H: 'm',
  depth: 'm',
  k: 'W/mK',
  cp: 'J/kgK',
  rho: 'kg/m³',
  mu: 'Pa·s',
  beta: '1/K',
  gravity: 'm/s²',
  generation: 'W/m³',
  dt: 's',
  h1: 'W/m²K',
  h2: 'W/m²K',
  area: 'm²',
  mass: 'kg',
  power: 'W',
  UA: 'W/K',
  hotFlow: 'kg/s',
  coldFlow: 'kg/s',
}
export default function Workspace() {
  const { project, run } = useEditor(),
    c = project.thermal,
    t = useT(),
    kind = c.kind,
    i = kinds.indexOf(kind)
  const [msg, P] = useState(''),
    [r, R] = useState<Result>(),
    [cell, S] = useState(0),
    [flux, V] = useState(false)
  const model = useRef(c)
  function change(o: Partial<Config>) {
    const thermal = { ...c, ...o, archive: undefined }
    model.current = thermal
    R(undefined)
    P('')
    set({ run: 'ready' })
    S(0)
    edit({ thermal })
  }
  useEffect(() => {
    if (c !== model.current) {
      model.current = c
      R(undefined)
      P('')
      S(0)
    }
    if (run !== 'running') return
    const w = new Worker(new URL('../../core/thermal/worker.ts', import.meta.url), { type: 'module' })
    let done = false
    P('0%')
    R(undefined)
    function finish(msg: string, r?: Result) {
      if (done || get().run !== 'running' || get().project.thermal !== c || get().page !== 'thermal')
        return
      done = true
      set({ run: 'ready' })
      P(msg)
      R(r)
      if (r) {
        const archive = JSON.stringify(r),
          thermal = { ...c, archive: archive.length <= 1500000 ? archive : undefined }
        model.current = thermal
        edit({ thermal })
      }
    }
    const timer = setTimeout(() => finish('TIMEOUT'), 45000)
    w.onmessage = (e) => {
      if (e.data.progress != null) P(Math.round(e.data.progress) + '%')
      else finish(e.data.error ?? '100%', e.data.result)
    }
    w.onerror = () => finish('WORKER ERROR')
    w.postMessage({ ...c, archive: undefined })
    return () => {
      clearTimeout(timer)
      w.terminate()
      if (!done && get().project.thermal === c) P('CANCELLED')
    }
  }, [run, c])
  const keys = [
    'hot cold initial L H depth k rho cp mu beta gravity generation n dt steps',
    'hot cold initial L H depth k rho cp generation n dt steps',
    'hot cold h1 h2 area',
    'initial cold h1 area mass cp emissivity power dt steps',
    'hot cold UA hotFlow coldFlow',
  ][i].split(' ')
  const formula = [
    'ρcp(∂T/∂t + u·∇T) = k∇²T + q‴',
    'ρcp ∂T/∂t = k∇²T + q‴',
    'U = 1 / (1/h₁ + Σ L/k + 1/h₂)',
    'mcₚ dT/dt = P − hAΔT − εσA(T⁴ − Tₐ⁴)',
    'Q = ε Cmin (Th − Tc)',
  ][i]
  const n = c.n,
    temp = r?.temperature ?? [],
    low = Math.min(...temp),
    high = Math.max(...temp),
    vx = (flux ? r?.qx : r?.u) ?? [],
    vy = (flux ? r?.qy : r?.v) ?? [],
    peak = Math.max(...vx.map((x, j) => Math.hypot(x, vy[j])), 1e-20)
  function csv() {
    if (!r) return
    download(
      'heat.csv',
      temp.length
        ? [
            'x_m,y_m,T_C,qx_Wm2,qy_Wm2,u_ms,v_ms',
            ...temp.map((T, j) =>
              [
                (((j % n) + 0.5) * c.L) / n,
                ((Math.floor(j / n) + 0.5) * c.H) / n,
                T,
                r.qx[j],
                r.qy[j],
                r.u[j],
                r.v[j],
              ].join(','),
            ),
          ].join('\n')
        : r.history.length
          ? r.history.map((x) => x.join(',')).join('\n')
          : Object.entries(r.data)
              .map((x) => x.join(','))
              .join('\n'),
    )
  }
  const desc = [
    t(
      'Closed air cavity. Left and right walls fixed at hot and cold. Insulated horizontal walls. Boussinesq buoyancy.',
      '밀폐 공기 공동입니다. 좌우 벽은 지정 온도, 상하는 단열이며 부력은 부시네스크 근사를 사용합니다.',
    ),
    t(
      'Solid plate. Fixed side temperatures and insulated top and bottom.',
      '고체 평판입니다. 좌우 지정 온도, 상하 단열 조건입니다.',
    ),
    t(
      'Steady wall layers in series. Enter thickness and conductivity.',
      '정상상태 다층 벽체입니다. 두께와 열전도율을 입력하세요.',
    ),
    t(
      'Uniform body temperature with ambient convection and radiation.',
      '물체의 온도는 균일하며 주변과 대류 및 복사로 열을 교환합니다.',
    ),
    t('Water on both sides, cp = 4180 J/kgK.', '양쪽 유체는 물이며 비열은 4180 J/kgK입니다.'),
  ][i]
  return (
    <main className="fem thermal">
      <div className="fTools">
        <Thermometer color="#ffad66" />
        <h2>{t('Heat Transfer', '열전달')}</h2>
        <span className="grow" />
        <small>SI · {t('Educational approximation', '교육용 근사')}</small>
        {run === 'running' ? (
          <button onClick={() => set({ run: 'ready' })}>{t('Cancel', '취소')}</button>
        ) : (
          <button className="run" onClick={() => set({ run: 'running' })}>
            <Play />
            {t('Solve heat', '열해석 실행')}
          </button>
        )}
      </div>
      <div className="fTools fTabs">
        {kinds.map((x, j) => (
          <button
            key={x}
            className={i === j ? 'active' : ''}
            onClick={() => {
              change(preset(x))
              V(j === 1)
            }}
          >
            {t(
              ['Natural convection', 'Conduction', 'Layered wall', 'Cooling', 'Heat exchanger'][j],
              ['자연대류', '열전도', '다층 벽체', '냉각', '열교환기'][j],
            )}
          </button>
        ))}
      </div>
      <div className="fGrid">
        <section>
          <h3>{t('Conditions', '해석 조건')}</h3>
          {keys.map((k) => (
            <label className="fInput" key={k}>
              {k} {units[k]}
              <input
                aria-label={k}
                type="number"
                step="any"
                value={Number(c[k as keyof Config])}
                onChange={(e) => change({ [k]: +e.target.value })}
              />
            </label>
          ))}
          {i === 2 && (
            <>
              <p>L (m) · k (W/mK)</p>
              {c.layers.map((pair, j) => (
                <div className="fTools" key={j}>
                  {pair.map((v, k) => (
                    <input
                      key={k}
                      type="number"
                      step="any"
                      value={v}
                      onChange={(e) => {
                        const layers = structuredClone(c.layers)
                        layers[j][k] = +e.target.value
                        change({ layers })
                      }}
                    />
                  ))}
                  <button
                    disabled={c.layers.length === 1}
                    onClick={() => change({ layers: c.layers.filter((_, a) => a !== j) })}
                  >
                    −
                  </button>
                </div>
              ))}
              <button
                disabled={c.layers.length >= 20}
                onClick={() => change({ layers: [...c.layers, [0.1, 0.5]] })}
              >
                + {t('Layer', '층')}
              </button>
            </>
          )}
          {i === 4 && (
            <label>
              <input
                type="checkbox"
                checked={c.parallel}
                onChange={(e) => change({ parallel: e.target.checked })}
              />
              {t('Parallel flow', '병류')}
            </label>
          )}
        </section>
        <section className="fView">
          <h3>{formula}</h3>
          <p>{desc}</p>
          {temp.length > 0 && (
            <>
              <div className="fTools">
                °C {fmt(low)}
                <i
                  style={{
                    height: 8,
                    flex: 1,
                    background:
                      low === high
                        ? '#35bc75'
                        : 'linear-gradient(90deg,#254bc5,cyan,#35bc75,yellow,#f33)',
                  }}
                />
                {fmt(high)}
              </div>
              <svg
                style={{ width: '100%', height: 'auto', maxHeight: '52vh' }}
                viewBox={'0 0 ' + n + ' ' + n}
              >
                {temp.map((v, j) => {
                  const x = j % n,
                    y = n - 1 - Math.floor(j / n),
                    a = (0.8 * vx[j]) / peak,
                    b = (-0.8 * vy[j]) / peak
                  return (
                    <g key={j} onClick={() => S(j)} style={{ cursor: 'crosshair' }}>
                      <rect
                        x={x}
                        y={y}
                        width={1.015}
                        height={1.015}
                        fill={
                          'hsl(' +
                          (225 - 222 * (high === low ? 0.5 : (v - low) / (high - low))) +
                          ' 80% 48%)'
                        }
                        stroke={cell === j ? 'white' : 'none'}
                        strokeWidth=".06"
                      >
                        <title>{fmt(v)} °C</title>
                      </rect>
                      {vx.length > 0 && (
                        <path
                          transform={'translate(' + (x + 0.5) + ' ' + (y + 0.5) + ')'}
                          d={
                            'M0 0L' +
                            a +
                            ' ' +
                            b +
                            'l' +
                            (-a * 0.4 + b * 0.25) +
                            ' ' +
                            (-b * 0.4 - a * 0.25)
                          }
                          stroke="#fff"
                          strokeWidth=".045"
                        />
                      )}
                    </g>
                  )
                })}
              </svg>
              {i === 0 && <button onClick={() => V(!flux)}>{flux ? 'q · W/m²' : 'u · m/s'} ⇄</button>}
              <Data
                data={{
                  'T °C': temp[cell],
                  'qx W/m²': r?.qx[cell],
                  'qy W/m²': r?.qy[cell],
                  'u m/s': r?.u[cell],
                  'v m/s': r?.v[cell],
                }}
              />
            </>
          )}
          {r && r.history.length > 0 && (
            <>
              <p>
                {i === 2
                  ? t('Interface → °C', '경계면 → °C')
                  : t('Time (s) → mean °C', '시간 (s) → 평균 °C')}
              </p>
              <Chart rows={r.history} />
            </>
          )}
        </section>
        <section>
          <h3>{t('Heat balance', '열수지')}</h3>
          <p role="status">{msg}</p>
          {r && (
            <>
              <Data data={{ ...r.data, ms: r.ms }} />
              <div className="fTools">
                <button onClick={csv}>CSV</button>
                <button
                  onClick={() =>
                    download(
                      'heat.json',
                      JSON.stringify({ version: 1, config: { ...c, archive: undefined }, result: r }),
                    )
                  }
                >
                  JSON
                </button>
              </div>
              {i === 1 && (
                <button
                  onClick={() => {
                    edit({
                      fem: {
                        ...bar(13),
                        L: c.L,
                        A: c.H * c.depth,
                        deltaT: r.data.meanC - c.initial,
                        source: 'Plate mean ΔT · uniform bar approximation',
                      },
                    })
                    go('fem')
                  }}
                >
                  {t('Mean ΔT → FEM', '평균 ΔT → FEM')}
                </button>
              )}
            </>
          )}
          {!r && c.archive && (
            <button onClick={() => download('heat.json', c.archive!)}>
              {t('Saved output', '저장 결과')}
            </button>
          )}
        </section>
      </div>
    </main>
  )
}
