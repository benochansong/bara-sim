import { useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, Play, Square } from 'lucide-react'
import { useEditor, get, set, edit, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import {
  config,
  meshSchema,
  grade,
  grades,
  dofs,
  names,
  koNames,
  properties,
  preset,
  type Config,
} from '../../core/fem/model'
import { geometry, importMesh } from '../../core/fem/geometry'
import type { Report } from '../../core/fem/studies'
import Viewport, { fields, type Pick } from './Viewport'
import { Results, Data } from './Results'
import './style.css'
const tabs =
    'Geometry Material Mesh Connection Load Boundary Analysis Solver Results Validation Experiment'.split(
      ' ',
    ),
  ko = '형상 재료 메시 연결 하중 경계조건 해석 솔버 결과 검증 실험'.split(' ')
const units: Record<string, string> = {
  L: 'm',
  H: 'm',
  depth: 'm',
  A: 'm²',
  I: 'm⁴',
  thickness: 'm',
  radius: 'm',
  E: 'Pa',
  rho: 'kg/m³',
  alpha: '1/K',
  yieldPa: 'Pa',
  F: 'N',
  M: 'Nm',
  pressure: 'Pa',
  gravity: 'm/s²',
  q: 'N/m',
  deltaT: 'K',
  limit: 'm',
  mass: 'kg',
  spring: 'N/m',
  damping: 'Ns/m',
  frequency: 'Hz',
}
const experiments = [0, 24, 4, 5, 2, 7, 8, 9, 1, 11, 12, 13, 14, 16, 20, 21, 10]
export default function Workspace() {
  const { project, run } = useEditor(),
    c = project.fem,
    t = useT()
  const [tab, B] = useState(0),
    [field, V] = useState(1),
    [mode, D] = useState(0),
    [pick, S] = useState<Pick>({ index: 0, node: true }),
    [msg, P] = useState(''),
    [report, R] = useState<Report>(),
    [unitsIn, U] = useState(1),
    [custom, J] = useState(''),
    [value, F] = useState(0),
    [axis, Y] = useState(0),
    [task, Q] = useState('solve')
  const requested = useRef('solve'),
    last = useRef(c)
  const busy = run === 'running',
    analytical = !c.custom && [11, 15, 16].includes(c.example)
  const preview = useMemo(() => {
      try {
        return { m: geometry(c) }
      } catch (e) {
        return { error: String(e) }
      }
    }, [c]),
    m = preview.m
  function change(p: Partial<Config>) {
    const fem = { ...c, ...p, archive: undefined }
    last.current = fem
    set({ run: 'ready' })
    edit({ fem })
    R(undefined)
    S({ node: true, index: 0 })
    V(1)
    D(0)
    P('')
  }
  function choose(i: number) {
    const fem = preset(i)
    last.current = fem
    set({ run: 'ready' })
    edit({ fem })
    P('')
    R(undefined)
    V(i === 14 ? 11 : 1)
    D(0)
    S({ node: true, index: 0 })
    J('')
    Q(i === 20 ? 'n' : i === 21 ? 'optimize' : 'solve')
  }
  function start(task = 'solve') {
    requested.current = task
    set({ run: 'running' })
  }
  useEffect(() => {
    if (last.current !== c) {
      last.current = c
      R(undefined)
      P('')
      S({ index: 0, node: true })
      D(0)
    }
    if (!busy) return
    const task = requested.current
    P('0%')
    R(undefined)
    let end = false
    const w = new Worker(new URL('../../core/fem/worker.ts', import.meta.url), { type: 'module' })
    const current = () =>
      !end && get().run === 'running' && get().project.fem === c && get().page === 'fem'
    const finish = (message: string, report?: Report) => {
      if (!current()) return
      end = true
      requested.current = 'solve'
      P(message)
      R(report)
      set({ run: 'ready' })
      if (report) {
        if (!report.solution?.modes.length && field === 11) V(1)
        const archive = JSON.stringify(report)
        const fem = { ...c, archive: archive.length <= 1500000 ? archive : undefined }
        last.current = fem
        edit({ fem })
        B(8)
        if (!fem.archive) P(t('Large result · export JSON', '대용량 결과 · JSON 내보내기'))
      }
    }
    const timer = setTimeout(() => finish('TIMEOUT'), 30000)
    w.onmessage = (e) => {
      if (!current()) return
      if (e.data.progress) P(e.data.progress + '%')
      else finish(e.data.error ?? '100%', e.data.report)
    }
    w.onerror = () => finish('WORKER ERROR')
    w.postMessage({ c: { ...c, archive: undefined }, task })
    return () => {
      clearTimeout(timer)
      w.terminate()
      if (!end && get().run === 'ready' && get().project.fem === c) {
        P('CANCELLED')
        requested.current = 'solve'
      }
    }
  }, [busy, c])
  function inputs(keys: string) {
    return keys
      .split(' ')
      .filter(Boolean)
      .map((key) => {
        const k = key as keyof Config
        return (
          <label className="fInput" key={k}>
            {key} {units[key]}
            <input
              aria-label={key}
              type="number"
              step="any"
              value={Number(c[k])}
              onChange={(e) =>
                change({
                  [k]: Number(e.target.value),
                  ...(['rho', 'E', 'nu', 'alpha'].includes(key) ? { grade: 9 } : {}),
                })
              }
            />
          </label>
        )
      })
  }
  function apply(text: string, unit = unitsIn) {
    try {
      const raw = JSON.parse(text)
      if (raw.config) {
        const b = config.parse(raw.config)
        const fem = { ...b, archive: undefined }
        set({ run: 'ready' })
        edit({ fem })
        Q('solve')
      } else {
        const b = importMesh(meshSchema.parse(raw), unit, [0, 0, 0])
        change({ custom: b, source: 'Mesh JSON', extraLoads: [], extraLocks: [], q: 0, pressure: 0 })
      }
      J('')
      P('JSON ✓')
    } catch {
      P('INVALID JSON / MESH')
    }
  }
  const i = c.example,
    kind = m?.kind,
    solid = kind === 'Solid' || kind === 'Stress' || kind === 'Strain'
  const mat = m ? properties(c) : undefined
  const active = report?.solution
  const effectiveMesh = useMemo(
    () =>
      m
        ? {
            ...m,
            loads: [...m.loads, ...c.extraLoads].map(([j, k, x]) => [j, k, x * c.factor]),
            locks: [...m.locks, ...c.extraLocks],
          }
        : undefined,
    [m, c],
  )
  const d = m ? dofs[m.kind] : 1
  return (
    <main className="fem">
      <div className="fTools">
        <Boxes color="#49d8bf" />
        <h2>{t('Finite Element Analysis', '유한요소해석')}</h2>
        <span className="grow" />
        <small>SI · FEM 1.0 · {t('Educational', '교육용')}</small>
        {busy ? (
          <button onClick={() => set({ run: 'ready' })}>
            <Square />
            {t('Cancel', '취소')}
          </button>
        ) : (
          <button disabled={!m} className="run" onClick={() => start(task)}>
            <Play />
            {t('Solve', '해석 실행')}
          </button>
        )}
      </div>
      <div className="fTools fTabs">
        {tabs.map((x, i) => (
          <button key={x} className={i === tab ? 'active' : ''} onClick={() => B(i)}>
            {t(x, ko[i])}
          </button>
        ))}
      </div>
      <div className="fGrid">
        <section>
          <h3>{t('Model library', '모델 라이브러리')}</h3>
          <select aria-label="FEM preset" value={i} onChange={(e) => choose(+e.target.value)}>
            {names.map((s, j) => (
              <option key={s} value={j}>
                {j + 1} · {t(s, koNames[j])}
              </option>
            ))}
          </select>
          <p>
            {c.custom ? 'Custom mesh' : t(names[i], koNames[i])} ·{' '}
            {analytical ? t('Analytical / ODE', '해석식 / ODE') : kind}
          </p>
          {c.source && <p>{c.source}</p>}
          {c.custom?.deltaTByElement?.length ? (
            <p>
              {t('Element ΔT', '요소별 ΔT')} {Math.min(...c.custom.deltaTByElement).toFixed(3)} –{' '}
              {Math.max(...c.custom.deltaTByElement).toFixed(3)} K ·{' '}
              {t('Uniform ΔT adds an offset.', '균일 ΔT는 추가 온도차입니다.')}
            </p>
          ) : null}
          <h3>{t(tabs[tab], ko[tab])}</h3>
          {tab === 0 && (
            <>
              {!c.custom &&
                inputs(
                  i === 15
                    ? 'mass spring damping frequency'
                    : i === 11
                      ? 'L radius'
                      : i === 16
                        ? 'L I effective'
                        : solid
                          ? 'L H thickness' + (i === 8 ? ' radius' : '')
                          : kind === 'Frame'
                            ? 'L H A I depth'
                            : 'L H A',
                )}
              <details>
                <summary>{t('Import analysis mesh', '해석 메시 가져오기')}</summary>
                <select value={unitsIn} onChange={(e) => U(+e.target.value)}>
                  <option value="1">m</option>
                  <option value=".001">mm</option>
                </select>
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (f && f.size <= 5000000) apply(await f.text())
                    else P('FILE LIMIT')
                  }}
                />
                {m && (
                  <button onClick={() => download('mesh.json', JSON.stringify(m))}>
                    {t('Export mesh', '메시 내보내기')}
                  </button>
                )}
                <p>
                  {t(
                    'FEM mesh JSON only. STEP and native CAD pending.',
                    'FEM 메시 JSON 지원. STEP 및 전용 CAD 준비 중.',
                  )}
                </p>
              </details>
              {project.objects
                .filter((o) => o.kind === 'Box' || o.coupled?.role === 'Beam')
                .slice(0, 12)
                .map((o) => (
                  <button
                    key={o.id}
                    onClick={() => {
                      const fem = {
                        ...preset(o.kind === 'Box' ? 10 : 4),
                        L: o.coupled?.lengthM ?? o.scale[0],
                        H: o.scale[1],
                        thickness: o.scale[2],
                        source: o.name + ' · local dimensions',
                      }
                      edit({ fem })
                    }}
                  >
                    {o.name} → {t('Idealize', '이상화')}
                  </button>
                ))}
            </>
          )}
          {tab === 1 && (
            <>
              <select value={c.grade} onChange={(e) => change(grade(+e.target.value))}>
                {grades.map((g, i) => (
                  <option key={g} value={i}>
                    {g}
                  </option>
                ))}
              </select>
              {inputs('E rho nu alpha yieldPa')}
              {mat && <Data data={{ 'G Pa': mat.G, 'K Pa': mat.K }} />}
              <p>
                {t(
                  'Illustrative, room temperature. Linear isotropic only. No certified grade.',
                  '상온 가정 예시값입니다. 등방성 선형탄성만 지원합니다. 인증 물성이 아닙니다.',
                )}
              </p>
            </>
          )}
          {tab === 2 && (
            <>
              {!c.custom && inputs('n')}
              <p>
                {t(
                  'Global subdivisions. Shared nodes are bonded.',
                  '전체 분할 수입니다. 공유 절점은 결합됩니다.',
                )}
              </p>
              {m && (
                <Data
                  data={{ nodes: m.nodes.length, elements: m.elements.length, DOF: m.nodes.length * d }}
                />
              )}
              {active && (
                <Data
                  data={{
                    'max aspect': Math.max(...active.elements.map((x) => x.aspect)),
                    'min det J': Math.min(...active.elements.map((x) => x.jacobian)),
                  }}
                />
              )}
            </>
          )}
          {tab === 3 && (
            <>
              <p>
                {t(
                  'Zero-based IDs. Edit SI nodes, elements, loads and locks.',
                  '0번부터 시작합니다. SI 절점·요소·하중·구속을 편집하세요.',
                )}
              </p>
              <textarea
                rows={14}
                value={custom || JSON.stringify(m)}
                onChange={(e) => J(e.target.value)}
              />
              <button
                onClick={() => {
                  U(1)
                  apply(custom || JSON.stringify(m), 1)
                }}
              >
                {t('Apply mesh', '메시 적용')}
              </button>
            </>
          )}
          {tab === 4 &&
            inputs(
              i === 11
                ? 'M factor'
                : i === 15
                  ? 'F factor'
                  : c.custom
                    ? 'factor gravity deltaT'
                    : 'F factor gravity deltaT' + (solid ? ' pressure' : kind === 'Frame' ? ' M q' : ''),
            )}
          {tab === 5 && (
            <>
              {!c.custom && (
                <select
                  value={c.support}
                  onChange={(e) => change({ support: e.target.value as Config['support'] })}
                >
                  {['Default', 'Fixed', 'Pinned', 'Both fixed', 'Free'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              )}
              <p>
                {t(
                  'Default follows the preset. Prescribed values use m or rad.',
                  '기본값은 예제를 따릅니다. 지정값 단위는 m 또는 rad입니다.',
                )}
              </p>
            </>
          )}
          {(tab === 4 || tab === 5) && m && (
            <>
              <p>{t('Select a node to add a condition.', '절점을 선택하여 조건을 추가하세요.')}</p>
              <div className="fTools">
                #{pick.node ? pick.index : '—'}
                <select value={axis % d} onChange={(e) => Y(+e.target.value)}>
                  {['X', 'Y', kind === 'Frame' ? 'Rz' : 'Z'].slice(0, d).map((x, i) => (
                    <option key={x} value={i}>
                      {x}
                    </option>
                  ))}
                </select>
              </div>
              <input type="number" value={value} onChange={(e) => F(+e.target.value)} />
              <button
                disabled={!pick.node}
                onClick={() => {
                  const k = tab === 4 ? 'extraLoads' : 'extraLocks'
                  change({ [k]: [...c[k], [pick.index, axis % d, value]] })
                }}
              >
                + {t('Add', '추가')}
              </button>
              <button onClick={() => change(tab === 4 ? { extraLoads: [] } : { extraLocks: [] })}>
                {t('Clear additions', '추가분 지우기')}
              </button>
              <pre>{JSON.stringify(tab === 4 ? effectiveMesh?.loads : effectiveMesh?.locks)}</pre>
            </>
          )}
          {tab === 6 && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={c.modes}
                  onChange={(e) => change({ modes: e.target.checked })}
                />
                {t('Lumped modal analysis', '집중질량 모드 해석')}
              </label>
              <p>
                {t(
                  'Small displacements. Slender beams ignore transverse shear. Truss members carry axial force only.',
                  '소변형 가정입니다. 세장보는 전단변형을 무시하고 트러스는 축력만 전달합니다.',
                )}
              </p>
            </>
          )}
          {tab === 7 && (
            <>
              <select
                value={c.method}
                onChange={(e) => change({ method: e.target.value as Config['method'] })}
              >
                {['Auto', 'Direct', 'CG', 'BiCGSTAB', 'GMRES'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              {inputs('tol max')}
              <p>Float64 · CSR · Worker · 30 s</p>
            </>
          )}
          {tab === 8 && (
            <>
              <p>
                {t(
                  'Select a node or element to inspect. Gray shows the undeformed mesh.',
                  '절점 또는 요소를 선택하세요. 회색은 변형 전 메시입니다.',
                )}
              </p>
              {active && (
                <>
                  <Data
                    data={{ 'max u (m)': active.maxDisplacement, 'max VM (Pa)': active.maxStress }}
                  />
                  <button onClick={() => B(9)}>{t('Validation', '검증')}</button>
                </>
              )}
            </>
          )}
          {tab === 9 && (
            <>
              <select value={task} onChange={(e) => Q(e.target.value)}>
                {['solve', 'n', 'A', 'thickness', 'F', 'L', 'optimize'].map((x, i) => (
                  <option key={x} value={x}>
                    {
                      [
                        t('Single solve', '단일 해석'),
                        t('Mesh study', '메시 비교'),
                        'A',
                        'thickness',
                        'F',
                        'L',
                        t('Minimum mass · bar', '최소 질량 · 봉'),
                      ][i]
                    }
                  </option>
                ))}
              </select>
              {task === 'optimize' && inputs('limit')}
              <p>
                {t(
                  'Compare stress and energy as well as displacement. Peaks near singularities may not converge.',
                  '변위와 함께 응력과 에너지를 비교하세요. 특이점 부근 최대응력은 수렴하지 않을 수 있습니다.',
                )}
              </p>
            </>
          )}
          {tab === 10 && (
            <>
              {experiments.map((x, k) => (
                <button key={k} onClick={() => choose(x)}>
                  {k + 1} · {t(names[x], koNames[x])}
                </button>
              ))}
              <button onClick={() => B(0)}>18 · JSON → FEM</button>
            </>
          )}
          <h3>{t('Solver monitor', '솔버 모니터')}</h3>
          <p role="status">{preview.error || msg || t('Awaiting solve', '해석 대기')}</p>
          {c.archive && !report && (
            <button onClick={() => download('archive.json', c.archive!)}>
              {t('Saved output · JSON', '저장 결과 · JSON')}
            </button>
          )}
        </section>
        <section className="fView">
          {analytical ? (
            <p>
              {t(
                'Formula / time response only. See the result inspector.',
                '공식 또는 시간 응답 전용입니다. 결과 패널을 확인하세요.',
              )}
            </p>
          ) : effectiveMesh &&
            effectiveMesh.nodes.length &&
            effectiveMesh.elements.length &&
            effectiveMesh.nodes.every((a) => a.length === 3) &&
            effectiveMesh.elements.every(
              (e) =>
                e.length === (kind === 'Solid' ? 4 : solid ? 3 : 2) &&
                e.every((j) => !!effectiveMesh.nodes[j]),
            ) ? (
            <>
              <div className="fTools">
                <select aria-label="Contour" value={field} onChange={(e) => V(+e.target.value)}>
                  {fields.map((x, i) => (
                    <option disabled={i === 11 && !active?.modes.length} key={x} value={i}>
                      {x}
                    </option>
                  ))}
                </select>
                {field === 11 ? (
                  <select value={mode} onChange={(e) => D(+e.target.value)}>
                    {active?.modes.map((a, i) => (
                      <option key={i} value={i}>
                        #{i + 1} · {a.hz.toFixed(3)} Hz
                      </option>
                    ))}
                  </select>
                ) : (
                  <label>
                    ×{' '}
                    <input
                      disabled={busy}
                      type="number"
                      value={c.scale}
                      onChange={(e) => {
                        const scale = +e.target.value
                        if (scale >= 0 && scale <= 1e8) {
                          const fem = { ...c, scale }
                          last.current = fem
                          edit({ fem })
                        }
                      }}
                    />
                  </label>
                )}
              </div>
              <Viewport
                m={effectiveMesh}
                r={active}
                scale={c.scale}
                pick={S}
                mode={mode}
                field={field}
              />
              <small>
                {effectiveMesh.nodes.length} {t('nodes', '절점')} · {effectiveMesh.elements.length}{' '}
                {t('elements', '요소')} ·{' '}
                {field === 11
                  ? t('Normalized mode', '정규화 모드')
                  : t('Deformation scale', '변형 배율') + ' ×' + (active ? c.scale : 0)}
              </small>
            </>
          ) : (
            <p>Invalid mesh</p>
          )}
        </section>
        <section>
          <h3>{t('Results explorer', '해석 결과')}</h3>
          {report && m ? (
            <Results c={c} m={m} report={report} pick={pick} select={S} />
          ) : (
            <p>
              {t(
                'Check dimensions, material, supports and SI loads. Solve to inspect displacements, reactions and stress.',
                '치수·재료·지지조건과 SI 하중을 확인한 뒤 해석을 실행하세요.',
              )}
            </p>
          )}
        </section>
      </div>
    </main>
  )
}
