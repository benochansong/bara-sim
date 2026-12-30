import { useState, useRef, useEffect } from 'react'
import { Wind, Play, Square } from 'lucide-react'
import { get, set, go, edit, useT, useEditor } from '../../stores/editor'
import {
  names,
  korean,
  preset,
  material,
  config,
  fluids,
  profile,
  type Config,
} from '../../core/cfd/model'
import type { Result } from '../../core/cfd/analysis'
import { mapWall } from '../../core/cfd/mapping'
import { wallSamples } from '../../core/cfd/post'
import { download } from '../../core/project/actions'
import { Data, Chart } from '../../components/Readings'
import Plot from './Plot'
import '../fem/style.css'
const tabs =
    'Geometry Domain Fluid Mesh Boundary Flow Turbulence Solver Results Validation Experiment'.split(
      ' ',
    ),
  ko = '형상 영역 유체 격자 경계조건 유동 난류 솔버 결과 검증 실험'.split(' ')
const labs = [0, 1, 3, 4, 5, 2, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 3]
const units: Record<string, string> = {
  L: 'm',
  H: 'm',
  depth: 'm',
  speed: 'm/s',
  initial: 'm/s',
  mu: 'Pa·s',
  rho: 'kg/m³',
  cp: 'J/kgK',
  conductivity: 'W/mK',
  massFlow: 'kg/s',
  dt: 's',
  gravity: 'm/s²',
  gradient: 'Pa/m',
  diameter: 'm',
  angle: '°',
  thrust: 'N',
  reference: 'Pa',
  diffusion: 'm²/s',
}
export default function Workspace() {
  const { project, run } = useEditor(),
    t = useT(),
    c = project.cfd,
    i = c.example,
    busy = run === 'running',
    simple = profile(i)
  const [tab, B] = useState(0),
    [msg, P] = useState(''),
    [result, R] = useState<Result>(),
    [cell, S] = useState(0),
    [task, Q] = useState(i === 19 ? 'grid' : 'solve'),
    [graph, G] = useState(0)
  const last = useRef(c),
    ref = useRef<HTMLDivElement>(null)
  function change(p: Partial<Config>, reset = false) {
    const cfd = reset ? config.parse(p) : { ...c, ...p, archive: undefined }
    last.current = cfd
    set({ run: 'ready' })
    edit({ cfd })
    R(undefined)
    S(0)
    P('')
    G(0)
    if (reset) Q(cfd.example === 19 ? 'grid' : 'solve')
  }
  useEffect(() => {
    if (c !== last.current) {
      last.current = c
      R(undefined)
      P('')
      S(0)
    }
    if (!busy) return
    P('0%')
    R(undefined)
    let end = false
    const w = new Worker(new URL('../../core/cfd/worker.ts', import.meta.url), { type: 'module' })
    const current = () =>
      get().page === 'cfd' && get().project.cfd === c && get().run === 'running' && !end
    function finish(msg: string, r?: Result) {
      if (!current()) return
      end = true
      set({ run: 'ready' })
      P(msg)
      if (r) {
        R(r)
        S(r.field.mask.findIndex(Boolean))
        B(8)
        const archive = JSON.stringify(r)
        if (archive.length <= 1800000) {
          const cfd = { ...c, archive }
          last.current = cfd
          edit({ cfd })
        } else P(t('Export large result via JSON', '대용량 결과는 JSON으로 내보내세요'))
      }
    }
    const timer = setTimeout(() => finish('TIMEOUT'), 45000)
    w.onmessage = (e) => {
      if (!current()) return
      if (e.data.progress !== undefined) P(e.data.progress + '%')
      else finish(e.data.error ?? '100%', e.data.result)
    }
    w.onerror = () => finish('WORKER ERROR')
    w.postMessage({ c: { ...c, archive: undefined }, task })
    return () => {
      clearTimeout(timer)
      w.terminate()
      if (!end && get().run === 'ready' && get().project.cfd === c) P('CANCELLED')
    }
  }, [busy, c])
  function inputs(keys: string) {
    return keys
      .split(' ')
      .filter(Boolean)
      .map((k) => (
        <label key={k} className="fInput">
          {k} {units[k]}
          <input
            type="number"
            aria-label={k}
            step="any"
            value={Number(c[k as keyof Config])}
            onChange={(e) =>
              change({
                [k]: +e.target.value,
                ...(['rho', 'mu', 'cp', 'conductivity'].includes(k) ? { fluid: 6 } : {}),
              })
            }
          />
        </label>
      ))
  }
  const name = t(names[i], korean[i]),
    field = result?.field,
    summary = result?.summary
  const probe = field ? Object.fromEntries(Object.entries(field).map(([k, v]) => [k, v[cell]])) : {}
  const assumptions = t(
    'Constant properties · Newtonian laminar model · educational only. High Re and stair-step walls limit accuracy.',
    '일정 물성 뉴턴 층류 교육 모델입니다. 높은 Re와 계단형 벽면에서는 정확도가 제한됩니다.',
  )
  const exports = {
    version: 'CFD 1.0',
    project: project.name,
    assumptions,
    config: { ...c, archive: undefined },
    result,
  }
  function print() {
    const data = JSON.stringify(exports, null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    download(
      'BARA-CFD.html',
      '<!doctype html><meta charset="utf-8"><title>BARA CFD</title><h1>BARA SIM · CFD 1.0</h1><p>' +
        assumptions +
        '</p><img style="width:100%" src="' +
        ref.current?.querySelector('canvas')?.toDataURL() +
        '"><pre style="white-space:pre-wrap">' +
        data +
        '</pre>',
    )
  }
  function csv() {
    if (field)
      download(
        'CFD.csv',
        [
          'i,j,fluid,u,v,speed,Pa,vorticity,scalar,Cp',
          ...field.mask.map((v, k) =>
            [
              k % c.nx,
              Math.floor(k / c.nx),
              v,
              ...(v
                ? [
                    field.u[k],
                    field.v[k],
                    field.speed[k],
                    field.pressure[k],
                    field.vorticity[k],
                    field.scalar[k],
                    field.Cp[k],
                  ]
                : []),
            ].join(','),
          ),
        ].join('\n'),
      )
  }
  function transfer() {
    if (field) {
      const r = mapWall(wallSamples(field, c.nx, c.ny), c.L, c.depth)
      edit({ fem: { ...r.fem, source: r.fem.source + ' · ' + summary?.time + ' s' } })
      go('fem')
    }
  }
  return (
    <main className="fem cfd">
      <div className="fTools">
        <Wind color="#42dfcd" />
        <h2>{t('Computational Fluid Dynamics', '전산유체역학')}</h2>
        <span className="grow" />
        <small>CFD 1.0 · Float64 · SI</small>
        {busy ? (
          <button onClick={() => set({ run: 'ready' })}>
            <Square />
            {t('Cancel', '취소')}
          </button>
        ) : (
          <button className="run" onClick={() => set({ run: 'running' })}>
            <Play />
            {t('Solve flow', '유동 계산')}
          </button>
        )}
      </div>
      <div className="fTools fTabs">
        {tabs.map((v, j) => (
          <button className={tab === j ? 'active' : ''} key={v} onClick={() => B(j)}>
            {t(v, ko[j])}
          </button>
        ))}
      </div>
      <div className="fGrid">
        <section>
          <h3>{t('Flow cases', '유동 예제')}</h3>
          <select
            aria-label="CFD preset"
            value={i}
            onChange={(e) => change(preset(+e.target.value), true)}
          >
            {names.map((s, j) => (
              <option value={j} key={s}>
                {j + 1} · {t(s, korean[j])}
              </option>
            ))}
          </select>
          <h3>{t(tabs[tab], ko[tab])}</h3>
          {c.origin && <p>{c.origin}</p>}
          {tab === 0 && (
            <>
              {[5, 6, 11, 13, 14, 15, 16].includes(i) &&
                inputs(
                  'diameter cx cy' +
                    (i === 14 ? ' angle' : '') +
                    ([15, 16].includes(i) ? ' thrust' : ''),
                )}
              <p>
                {t(
                  'Import CFD scenario JSON. Source geometry remains unchanged.',
                  'CFD 설정 JSON을 불러옵니다. 원본 형상은 보존합니다.',
                )}
              </p>
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  try {
                    const f = e.target.files?.[0]
                    if (!f || f.size > 8000000) throw Error()
                    const data = JSON.parse(await f.text())
                    if (data.version !== 'CFD 1.0') throw Error()
                    change(config.parse(data.config), true)
                  } catch {
                    P('INVALID CFD JSON')
                  }
                }}
              />
              <button
                onClick={() => download('case.json', JSON.stringify({ ...exports, result: undefined }))}
              >
                {t('Export case', '설정 내보내기')}
              </button>
              {project.objects
                .filter((o) => o.line && o.kind === 'Straight Pipe')
                .slice(0, 10)
                .map((o) => (
                  <button
                    key={o.id}
                    onClick={() =>
                      change(
                        {
                          ...preset(2),
                          L: o.line!.length,
                          H: o.line!.diameter,
                          origin: o.name + ' · water, 20 Pa/m',
                        },
                        true,
                      )
                    }
                  >
                    {o.name} → L,D
                  </button>
                ))}
              {project.objects
                .filter((o) => o.building && /Duct|Air Handling|Fan|Rack/.test(o.kind))
                .slice(0, 10)
                .map((o) => (
                  <button
                    key={o.id}
                    onClick={() => {
                      const b = preset(o.kind.includes('Rack') ? 12 : 10)
                      change(
                        {
                          ...b,
                          speed: 0,
                          massFlow: (b.rho * o.building!.flow * o.building!.fan) / 360000,
                          origin: o.name + ' · nominal m³/h',
                        },
                        true,
                      )
                    }}
                  >
                    {o.name} → {t('Air inlet', '급기')}
                  </button>
                ))}
              {project.objects
                .filter((o) => o.kind === 'Box')
                .map((o) => (
                  <button
                    key={o.id}
                    onClick={() =>
                      change(
                        {
                          ...preset(6),
                          diameter: o.scale[0],
                          H: 3 * o.scale[0],
                          L: 7 * o.scale[0],
                          origin: o.name,
                        },
                        true,
                      )
                    }
                  >
                    {o.name} → 2D
                  </button>
                ))}
            </>
          )}
          {tab === 1 && inputs('L H depth')}
          {tab === 2 && (
            <>
              <select value={c.fluid} onChange={(e) => change(material(+e.target.value))}>
                {fluids.map((f, j) => (
                  <option key={f} value={j}>
                    {f}
                  </option>
                ))}
              </select>
              {inputs('rho mu cp conductivity')}
              {c.rho > 0 && <Data data={{ 'ν m²/s': c.mu / c.rho }} />}
              <p>{t('Illustrative constants near room temperature', '상온 가정 예시 물성')}</p>
            </>
          )}
          {tab === 3 && (
            <>
              {inputs('nx ny')}
              {c.nx > 0 && c.ny > 0 && (
                <Data
                  data={{ dx: c.L / c.nx, dy: c.H / c.ny, volume: (c.L * c.H * c.depth) / c.nx / c.ny }}
                />
              )}
            </>
          )}
          {tab === 4 && (
            <>
              {inputs(
                (simple && i !== 0 ? 'gradient' : i === 4 || i === 0 ? 'speed' : 'speed massFlow') +
                  ' reference',
              )}
              {!simple && i !== 4 && (
                <label>
                  <input
                    type="checkbox"
                    checked={c.slip}
                    onChange={(e) => change({ slip: e.target.checked })}
                  />
                  {t('Slip top / bottom', '상하 미끄럼 벽')}
                </label>
              )}
              <p>
                {i === 4
                  ? t('Moving lid · closed walls', '이동 상판 · 밀폐 벽')
                  : simple
                    ? t('Fully developed', '완전 발달 유동')
                    : t(
                        'Left inlet. Set speed to zero to specify mass flow. Right pressure outlet.',
                        '왼쪽 유입입니다. 질량유량 지정 시 속도는 0으로 설정하세요. 오른쪽 압력 출구입니다.',
                      )}
              </p>
            </>
          )}
          {tab === 5 &&
            (!simple ? (
              inputs('initial gravity scalar inletScalar diffusion source')
            ) : (
              <p>∇ · (μ ∇u) = −G</p>
            ))}
          {tab === 6 && (
            <p>
              {t(
                'Laminar only. RANS, LES, DNS, compressible and multiphase solvers pending.',
                '층류 전용입니다. RANS·LES·DNS·압축성·다상 솔버 준비 중입니다.',
              )}
            </p>
          )}
          {tab === 7 && (
            <>
              {inputs(simple ? 'max' : 'steps dt tolerance max')}
              {!simple && (
                <>
                  <select
                    value={c.scheme}
                    onChange={(e) => change({ scheme: e.target.value as Config['scheme'] })}
                  >
                    <option>Upwind</option>
                    <option>Central</option>
                  </select>
                  <label>
                    <input
                      type="checkbox"
                      checked={c.adaptive}
                      onChange={(e) => change({ adaptive: e.target.checked })}
                    />
                    {t('Adaptive step', '적응 시간 간격')}
                  </label>
                </>
              )}
            </>
          )}
          {tab === 8 && (
            <>
              <h3>{name}</h3>
              {summary && <Data data={summary} />}
            </>
          )}
          {tab === 9 && (
            <>
              <select value={task} onChange={(e) => Q(e.target.value)}>
                {['solve', 'grid', 'mu', 'speed', 'dt'].map((x, j) => (
                  <option value={x} key={x}>
                    {[t('Single solve', '단일 계산'), t('Grid study', '격자 비교'), 'μ', 'U', 'Δt'][j]}
                  </option>
                ))}
              </select>
              <p>
                {t(
                  'Transient results can have different end times. Compare at equal physical time.',
                  '비정상 해석은 최종 물리 시간이 다를 수 있습니다. 같은 시각의 값을 비교하세요.',
                )}
              </p>
            </>
          )}
          {tab === 10 &&
            labs.map((x, j) => (
              <button
                key={j}
                onClick={() => {
                  change(preset(x), true)
                  if (j === 17) B(7)
                }}
              >
                {j + 1} · {t(names[x], korean[x])}
              </button>
            ))}
          <h3>{t('Solver monitor', '솔버 모니터')}</h3>
          <p role="status">{msg || t('Ready', '준비')}</p>
          {c.archive && !result && (
            <button onClick={() => download('field.json', c.archive!)}>
              {t('Archived field', '저장 유동장')}
            </button>
          )}
        </section>
        <section className="fView" ref={ref}>
          <h3>{name}</h3>
          <Plot key={i} c={c} result={result} pick={S} />
          <p>{simple ? 'FVM · μ∇²u = −G' : 'MAC · ∇·u = 0 · ∂u/∂t + ∇·(u⊗u) = −∇p/ρ + ν∇²u + g'}</p>
          {result && (
            <>
              <div className="fTools">
                <button onClick={() => download('CFD.json', JSON.stringify(exports))}>JSON</button>
                <button onClick={csv}>CSV</button>
                <button onClick={print}>{t('Print HTML', '인쇄용 HTML')}</button>
                {[3, 17, 18, 21].includes(i) && (
                  <button onClick={transfer}>{t('Top wall → FEM', '상부 벽 → FEM')}</button>
                )}
              </div>
              {result.study.map((s, j) => (
                <details key={j}>
                  <summary>
                    #{j + 1} · {s.ms ?? s.D}
                  </summary>
                  <Data data={s} />
                </details>
              ))}
            </>
          )}
          <p>{assumptions}</p>
        </section>
        <section>
          <h3>{t('Flow results', '유동 결과')}</h3>
          {result && (
            <>
              <b>
                {t(result.status, result.status === 'COMPLETED' ? '시간 적분 완료' : '수렴')} ·{' '}
                {result.ms.toFixed(1)} ms
              </b>
              <p>{summary?.warning}</p>
              <h3>
                {t('Cell', '셀')} [{cell % c.nx}, {Math.floor(cell / c.nx)}]
              </h3>
              <Data data={probe} />
              <select value={graph} onChange={(e) => G(+e.target.value)}>
                {[
                  'y → u',
                  't → Δu',
                  't → ∇·u',
                  't → Δṁ',
                  't → residual p',
                  't → u',
                  't → p',
                  't → CFL',
                ].map((x, j) => (
                  <option key={x} value={j} disabled={!!j && !result.history.length}>
                    {x}
                  </option>
                ))}
              </select>
              {graph === 0 ? (
                <Chart rows={result.profile} />
              ) : (
                !!result.history.length && <Chart rows={result.history.map((a) => [a[0], a[graph]])} />
              )}
            </>
          )}
          <p>
            {t(
              'Convergence of pressure iterations alone does not establish steady flow.',
              '압력 반복 수렴만으로 정상 유동이 입증되지는 않습니다.',
            )}
          </p>
        </section>
      </div>
    </main>
  )
}
