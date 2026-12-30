import { useState } from 'react'
import { get, useEditor, edit, set, useT } from '../../stores/editor'
import { active, live } from '../../core/simulation/Runtime'
import { change, select, useSelected } from '../../core/project/actions'
import { Choice, Check, Num, Vector } from '../../components/Fields'
import { Analysis } from '../../components/Analysis'
import {
  workers,
  guards,
  construction,
  electric,
  fire,
  ppe,
  lifting,
  other,
  hazards,
  poses,
  has,
  controls,
  training,
  safety,
  type Safety,
} from './catalog'
import { props, score, guarded, leq, type Prop } from './engine'
import { names, example, prop, type Kind } from './examples'
import { points, ghs, sds, loto, topics, lessons, labs, scenes } from './lessons'
import { Workflow, Exam, Results, update, text, focus } from './workflow'
export const safetyTabs = [
  ['Safety', '안전'],
  ['Mechanical', '기계'],
  ['Construction', '건설'],
  ['Electrical', '전기'],
  ['Chemical', '화학'],
  ['Fire', '화재'],
  ['Ergonomics', '인간공학'],
  ['PPE', '보호구'],
  ['Risk Assessment', '위험성평가'],
  ['Training', '교육'],
  ['Exam', '시험'],
  ['Analysis', '분석'],
]
function load(i: number) {
  const { p, selected } = example(i)
  set({ run: 'ready' })
  edit(
    {
      objects: p.objects,
      training: p.training,
      control: p.control,
      climate: p.climate,
      fluid: p.fluid,
      factory: p.factory,
    },
    [selected.id],
  )
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 80)
}
function install(k: Kind, target?: Prop) {
  const list = get().project.objects,
    a = prop(k, target ? [...target.position] : [0, 0, 0], target?.id)
  edit({ objects: [...list, a] }, [a.id])
}
export function Trip() {
  const t = useT(),
    c = useEditor((s) => s.project.training)
  live((s) => s.data)
  return (
    <>
      <button
        style={{ color: '#ff8978', fontWeight: 700 }}
        onClick={() => update({ emergency: !c.emergency })}
      >
        {c.emergency ? t('Release', '해제') : t('E-STOP', '비상정지')}
      </button>
      {active?.safety.latched && (
        <button
          disabled={c.emergency}
          onClick={() => {
            set({ run: 'ready' })
            set({ run: 'running' })
          }}
        >
          {t('Reset & restart', '초기화 후 재시작')}
        </button>
      )}
    </>
  )
}
import { useTerm } from '../../i18n/terms'
export function SafetyLibrary() {
  const term = useTerm()
  const t = useT(),
    o = useSelected()
  return (
    <>
      {[workers, hazards, guards, construction, electric, fire, ppe, lifting, other].map((group, i) => (
        <details key={i}>
          <summary>
            {t(
              [
                'Worker',
                'Hazard',
                'Machine guard',
                'Construction',
                'Electrical',
                'Fire',
                'PPE',
                'Lifting',
                'Environment',
              ][i],
              ['작업자', '위험요인', '방호장치', '건설', '전기', '화재', '보호구', '양중', '환경'][i],
            )}
          </summary>
          {group.map((k) => (
            <button
              key={k}
              onClick={() =>
                install(k, o?.safety && has(hazards, o.kind) && i >= 2 ? (o as Prop) : undefined)
              }
            >
              + {term(k)}
            </button>
          ))}
        </details>
      ))}
      <details open>
        <summary>{t('Scenarios · replace scene', '훈련 · 장면 교체')}</summary>
        {names.map((name, i) => (
          <button key={i} onClick={() => load(i)}>
            {term(name)}
          </button>
        ))}
      </details>
      <details>
        <summary>{t('15 experiments', '실험 15개')}</summary>
        {labs.map((x, i) => (
          <button key={x} onClick={() => load(scenes[i])}>
            {i + 1} · {x}
          </button>
        ))}
      </details>
    </>
  )
}
export function SafetyPanel({ tab, capture }: { tab: string; capture: () => string }) {
  const { project: p } = useEditor(),
    t = useT(),
    c = p.training,
    o = useSelected(),
    all = props(p),
    risks = all.filter((x) => has(hazards, x.kind)),
    staff = all.filter((x) => has(workers, x.kind)),
    e = active?.safety,
    idx = topics.indexOf(tab)
  live((s) => s.data)
  const selected = o?.safety ? (o as Prop) : undefined
  const meters = all.filter((x) => x.kind === 'Noise Meter'),
    noise = leq(meters.map((x) => x.safety))
  return (
    <>
      <p style={{ color: e?.latched ? '#ff9779' : '#6ddfc9' }}>
        {e?.latched
          ? '■ ' + e.reason
          : t('Virtual training · no certification', '가상 교육 · 인증 효력 없음')}
      </p>
      {idx >= 0 && <p>{t(lessons[idx][0], lessons[idx][1])}</p>}
      {tab === 'Analysis' ? (
        <>
          <Results capture={capture} />
          <Analysis />
        </>
      ) : tab === 'Exam' ? (
        <Exam />
      ) : (
        <>
          {tab === 'Training' && (
            <>
              <h3>
                {t('Guided tour', '안내 투어')} · {c.visited.length}/{risks.length}
              </h3>
              <Choice
                name="Camera"
                options={training.shape.camera.removeDefault().options}
                value={c.camera}
                on={(camera) => update({ camera: camera as typeof c.camera })}
              />
              {risks.map((a, i) => (
                <button
                  key={a.id}
                  onClick={() => {
                    focus(a.id)
                    update({ visited: [...new Set([...c.visited, a.id])] })
                  }}
                >
                  {c.visited.includes(a.id) ? '✓' : ''} {i + 1} · {a.name}
                </button>
              ))}
              <Workflow />
            </>
          )}
          {tab === 'Mechanical' && (
            <>
              {points.map((a) => (
                <details key={a[0]}>
                  <summary>{t(a[0], a[1])}</summary>
                  <p>{t(a[2], a[3])}</p>
                  <p>↻ ⇄ ↺ · {a[4]}</p>
                  <button onClick={() => install(a[0] as Kind)}>
                    {t('Mark hazard', '위험점 추가')}
                  </button>
                </details>
              ))}
            </>
          )}
          {tab === 'Construction' && (
            <>
              <p>
                {t(
                  'Inspect the platform, braces, access, edge protection and base separately. No structural calculation.',
                  '발판·가새·통로·난간·받침을 각각 점검하세요. 구조 계산은 제공하지 않습니다.',
                )}
              </p>
              {construction.map((k) => (
                <div key={k}>
                  {all.some((x) => x.kind === k && x.safety.installed) ? '✓' : '—'} {k}
                </div>
              ))}
            </>
          )}
          {tab === 'Electrical' && (
            <>
              <h3>LOTO · {c.loto}/7</h3>
              <p>
                {t(
                  'Training sequence only. Actual isolation requires site procedures and authorized personnel.',
                  '가상 순서 훈련입니다. 실제 격리는 현장 작업표준과 권한 있는 담당자 확인이 필요합니다.',
                )}
              </p>
              <Choice
                name="Energy"
                options={[
                  'Electrical',
                  'Mechanical',
                  'Hydraulic',
                  'Pneumatic',
                  'Thermal',
                  'Stored',
                  'Gravity',
                ]}
                value={c.energy || 'Electrical'}
                on={(energy) => update({ energy })}
              />
              {loto.map(([en, ko], i) => (
                <button key={en} disabled={i !== c.loto} onClick={() => update({ loto: i + 1 })}>
                  {i < c.loto ? '✓ ' : ''}
                  {t(en, ko)}
                </button>
              ))}
              <button onClick={() => update({ loto: 0 })}>{t('Reset lesson', '학습 초기화')}</button>
              <p>
                {t('Residual energy review', '잔류에너지 검토')} · {c.loto >= 5 ? '✓' : '—'}
              </p>
              {p.objects
                .filter((x) => x.electric)
                .map((x) => (
                  <div key={x.id}>
                    {x.name} · {active?.electrical.result?.readings.get(x.id)?.v.toFixed(2) ?? '—'} V{' '}
                    {active?.electrical.trips.has(x.id) ? 'TRIP' : ''}
                  </div>
                ))}
            </>
          )}
          {tab === 'Chemical' && <Chemical />}
          {tab === 'Fire' && (
            <>
              <Check
                name={t('Alarm / evacuate', '경보 / 대피')}
                value={c.alarm}
                on={(alarm) => update({ alarm })}
              />
              <p>
                {t('Assembled', '집결')} · {staff.filter((x) => e?.workers.get(x.id)?.arrival).length}/
                {staff.length}
              </p>
              {staff.map((x) => {
                const a = e?.workers.get(x.id)
                return (
                  <div key={x.id}>
                    {x.name} · {a?.status} {a?.arrival.toFixed(2)} s
                  </div>
                )
              })}
              <svg viewBox="-6 -4 12 8" style={{ background: '#0a1828' }}>
                {all.map((a) => (
                  <circle
                    key={a.id}
                    cx={a.position[0]}
                    cy={a.position[2]}
                    r=".16"
                    fill={a.kind === 'Blocked Route' ? '#ff5160' : '#80a6bd'}
                  />
                ))}
                {staff.map((o) => {
                  const w = e?.workers.get(o.id)
                  return (
                    w && (
                      <g key={o.id}>
                        <polyline
                          stroke="#59d9cd"
                          strokeWidth=".07"
                          fill="none"
                          points={[w.pos, ...w.path].map((v) => v.x + ',' + v.z).join(' ')}
                        />
                        <circle cx={w.pos.x} cy={w.pos.z} r=".18" fill="orange" />
                      </g>
                    )
                  )
                })}
              </svg>
            </>
          )}
          {tab === 'PPE' && (
            <details>
              <summary>{t('Scenario requirements', '시나리오 요구 보호구')}</summary>
              {ppe.map((k) => (
                <Check
                  key={k}
                  name={k}
                  value={c.required.includes(k)}
                  on={(on) =>
                    update({ required: on ? [...c.required, k] : c.required.filter((v) => v !== k) })
                  }
                />
              ))}
            </details>
          )}
          {tab === 'Risk Assessment' && (
            <>
              <Num
                name="Matrix"
                min={3}
                max={5}
                step={1}
                value={c.matrix}
                on={(v) => update({ matrix: Math.round(v) })}
              />
              <p>
                {t(
                  'Likelihood low → frequent · severity minor → severe. User ratings, not probabilities.',
                  '가능성 낮음 → 잦음 · 중대성 경미 → 심각. 사용자가 매긴 교육 점수이며 확률이 아닙니다.',
                )}
              </p>
              <p>
                {t(
                  'Eliminate → Substitute → Engineer → Administer → PPE',
                  '제거 → 대체 → 공학적 대책 → 관리적 대책 → 보호구',
                )}
              </p>
            </>
          )}
          {tab === 'Safety' && (
            <>
              <Check
                name={t('Inspection review', '점검 결과 보기')}
                value={c.inspection}
                on={(inspection) => update({ inspection })}
              />
              {c.inspection &&
                risks.map((a) => (
                  <button key={a.id} onClick={() => focus(a.id)}>
                    {a.safety.found ? '✓' : '✗'} {a.name}
                  </button>
                ))}
              {noise !== undefined && <p>Leq {noise.toFixed(2)} dB · 10 log₁₀ Σ(t·10ᴸ⁄¹⁰)/Σt</p>}
              {e?.events.slice(0, 8).map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </>
          )}
          {staff.length > 0 && (
            <details open={['PPE', 'Ergonomics'].includes(tab)}>
              <summary>
                {t('Workers', '작업자')} · {staff.length}
              </summary>
              {staff.map((x) => (
                <button key={x.id} onClick={() => select(x.id)}>
                  {x.name} · {e?.workers.get(x.id)?.status ?? x.safety.task}
                </button>
              ))}
            </details>
          )}
          {selected ? (
            <Inspector key={selected.id} o={selected} />
          ) : (
            <p>{t('Select a worker, hazard or device.', '작업자·위험점·장치를 선택하세요.')}</p>
          )}
        </>
      )}
    </>
  )
}
function Inspector({ o }: { o: Prop }) {
  const { project: p } = useEditor(),
    t = useT(),
    c = p.training,
    a = o.safety,
    all = props(p),
    risk = has(hazards, o.kind),
    worker = has(workers, o.kind),
    lesson = points.find((v) => v[0] === o.kind),
    target = p.objects.find((x) => x.id === a.target)
  const term = useTerm()
  const patch = (v: Partial<Safety>) => change(o, { safety: { ...a, ...v } })
  const flag = (k: keyof Safety, name: string) => (
    <Check key={k} name={name} value={!!a[k]} on={(v) => patch({ [k]: v })} />
  )
  const num = (k: keyof Safety, name: string, min = 0, max = 1e6) => (
    <Num key={k} name={name} value={a[k] as number} min={min} max={max} on={(v) => patch({ [k]: v })} />
  )
  const status = target && active,
    reading = target?.id
  return (
    <>
      <h3>
        {term(o.name)} · {o.id.slice(0, 5)}
      </h3>
      {risk && (
        <>
          {lesson && (
            <p>
              ↻ {t(lesson[2], lesson[3])} · {lesson[4]}
            </p>
          )}
          {flag('found', t('Identified', '위험 발견'))}
          {num('radius', 'Zone m', 0.05)}
          <p>
            {t('Access barrier', '접근 방호')} · {guarded(o, all) ? '✓' : '—'}{' '}
            {active?.safety.contacts.has(o.id) ? '⚠' : ''}
          </p>
          <div className="parts">
            {(
              (
                {
                  Falling: ['Safety Railing', 'Opening Cover'],
                  'Falling Object': ['Toe Board', 'Barricade'],
                  'Electrical Hazard': ['Insulating Barrier', 'Lockout Device'],
                  'Fire Hazard': ['Fire Alarm', 'Smoke Detector', 'Fire Extinguisher'],
                  'Noise Hazard': ['Noise Meter', 'Acoustic Screen'],
                  'Chemical Exposure': ['Local Ventilation', 'Warning Sign'],
                  'Confined Space': ['Gas Monitor', 'Local Ventilation'],
                  'Thermal Hazard': ['Warning Sign', 'Barricade'],
                  'Ergonomic Hazard': ['Training Table'],
                  'Vehicle Collision': ['Area Scanner', 'Barricade'],
                } as Record<string, string[]>
              )[o.kind] ?? ['Fixed Guard', 'Interlocked Guard', 'Light Curtain', 'Safety Fence']
            ).map((k) => (
              <button key={k} onClick={() => install(k as Kind, o)}>
                + {term(k)}
              </button>
            ))}
          </div>
          <h3>
            {t('Risk estimate', '위험도 추정')} · {score(a.likelihood, a.severity, c.matrix)} →{' '}
            {score(a.after, a.residual, c.matrix)}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + c.matrix + ',1fr)', gap: 2 }}>
            {Array.from({ length: c.matrix ** 2 }, (_, i) => {
              const l = (i % c.matrix) + 1,
                s = c.matrix - Math.floor(i / c.matrix),
                v = l * s
              return (
                <button
                  style={{
                    padding: 6,
                    background: 'hsl(' + (120 - (120 * v) / c.matrix ** 2) + ' 42% 27%)',
                    border:
                      l === a.after && s === a.residual ? '1px solid white' : '1px solid transparent',
                  }}
                  key={i}
                  onClick={() => patch({ after: l, residual: s })}
                >
                  {v}
                </button>
              )
            })}
          </div>
          {(['likelihood', 'severity', 'after', 'residual'] as const).map((k, i) => (
            <Num
              key={k}
              name={t(
                ['Initial L', 'Initial S', 'After L', 'After S'][i],
                ['개선 전 가능성', '개선 전 중대성', '개선 후 가능성', '개선 후 중대성'][i],
              )}
              value={Math.min(a[k], c.matrix)}
              min={1}
              max={c.matrix}
              step={1}
              on={(v) => patch({ [k]: Math.round(v) })}
            />
          ))}
          <Choice
            name="Control"
            options={controls}
            value={a.control}
            on={(control) => patch({ control: control as Safety['control'] })}
          />
          {text(t('Exposure / finding', '노출 조건 / 점검 내용'), a.notes, (notes) => patch({ notes }))}
          {text(t('Corrective action', '개선 대책'), a.action, (action) => patch({ action }))}
          {flag('verified', t('Reviewed', '개선 검토'))}
        </>
      )}
      {worker ? (
        <>
          <Choice
            name="Task"
            value={a.task}
            options={safety.shape.task.removeDefault().options}
            on={(task) => patch({ task: task as Safety['task'] })}
          />
          <Choice
            name="Pose"
            value={a.pose}
            options={poses}
            on={(pose) => patch({ pose: pose as Safety['pose'] })}
          />
          {num('speed', 'm/s', 0, 5)}
          {num('bend', 'Δ °', -90, 90)}
          {num('weight', 'Load kg')}
          {num('repeat', 'Cycles')}
          <p>
            {t('Posture illustration only', '자세 시각화 전용')} ·{' '}
            {c.required.filter((k) => !a.ppe.includes(k)).join(' / ')}
          </p>
          {ppe.map((k) => (
            <Check
              name={k}
              key={k}
              value={a.ppe.includes(k)}
              on={(v) => patch({ ppe: v ? [...a.ppe, k] : a.ppe.filter((x) => x !== k) })}
            />
          ))}
          {flag('checked', t('Condition checked', '상태 점검'))}
          {flag('anchored', t('Virtual tether connected', '가상 안전대 연결'))}
          {a.route.map((v, i) => (
            <Vector
              key={i}
              name={'P' + (i + 1)}
              value={v}
              on={(x) => patch({ route: a.route.map((y, j) => (i === j ? x : y)) })}
            />
          ))}
          <button onClick={() => patch({ route: [...a.route, [0, 0, 0]] })}>+ Waypoint</button>
          <button onClick={() => patch({ route: a.route.slice(0, -1) })}>−</button>
        </>
      ) : (
        <>
          {!risk && (
            <>
              {has(guards, o.kind) && (
                <p>
                  {t(
                    'Linked zones only · access is estimated by distance. Opening an interlocked gate stops the simulated plant.',
                    '연결 구역의 거리로 접근을 판정합니다. 인터록 문을 열면 가상 설비가 정지합니다.',
                  )}
                </p>
              )}
              {flag('installed', t('Installed', '설치'))}
              {flag('open', t('Open / triggered', '열림 / 작동'))}
              {has(lifting, o.kind) && (
                <>
                  {num('weight', 'kg')}
                  {num('capacity', 'Max kg')}
                  {a.weight > a.capacity && <p>⚠ OVERLOAD</p>}
                </>
              )}
              {o.kind === 'Noise Meter' && (
                <>
                  {num('db', 'dB', 0, 200)}
                  {num('hours', 'h')}
                </>
              )}
              {o.kind === 'Chemical Container' && (
                <>
                  <img alt="GHS" width="70" src={'/ghs/' + (a.ghs + 1) + '.png'} />
                  <Choice
                    name="GHS"
                    options={ghs.map((v) => v[0])}
                    value={ghs[a.ghs][0]}
                    on={(v) => patch({ ghs: ghs.findIndex((x) => x[0] === v) })}
                  />
                  {flag('leak', t('Leak alert', '누출 경보'))}
                  {a.leak && (
                    <p>⚠ {t('Restrict access · review evacuation', '접근 제한 · 대피 검토')}</p>
                  )}
                </>
              )}
            </>
          )}
          <label>
            Target
            <select value={a.target} onChange={(e) => patch({ target: e.target.value })}>
              <option value="">—</option>
              {p.objects
                .filter((x) => x !== o)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.id.slice(0, 4)}
                  </option>
                ))}
            </select>
          </label>
          {target && <button onClick={() => focus(target.id)}>{t('Locate', '위치 확인')}</button>}
          {status && reading && (
            <p>
              {status.safety.latched ? 'STOP' : status.motion.state.get(reading)?.rpm.toFixed(1)} ·{' '}
              {target?.line && (
                <>
                  {' '}
                  {status.fluid.sample(reading)['Flow L/s']?.toFixed(2)} L/s ·{' '}
                  {status.fluid.sample(reading)['Inlet kPa']?.toFixed(1)} kPa
                </>
              )}
              {target?.electric && (
                <> {status.electrical.result?.readings.get(reading)?.v.toFixed(1)} V</>
              )}
              {status.factory.machines.get(reading)?.count} {status.robot.states.get(reading)?.fault}{' '}
              {target?.building && (
                <> {status.building.values.get(reading)?.['Rack °C ≈']?.toFixed(1)} °C</>
              )}
            </p>
          )}
        </>
      )}
      {['Confined Space', 'Gas Monitor', 'Manhole'].includes(o.kind) && (
        <>
          <p>
            ⚠{' '}
            {t(
              'Scenario readings only. Never infer entry permission or attempt untrained rescue.',
              '가상 수치입니다. 출입을 판단하거나 무단 진입·비전문 구조를 시도하지 마세요.',
            )}
          </p>
          {num('oxygen', 'O₂ %', 0, 100)}
          {num('gas', 'Gas ppm')}
          {flag('permit', 'Permit')}
          {flag('observer', 'Observer')}
          {flag('vent', 'Ventilation')}
          {(!a.permit || !a.observer || !a.vent) && <p>⚠ RESTRICTED</p>}
        </>
      )}
      {['Forklift', 'Training Load'].includes(o.kind) && (
        <>
          {num('speed', 'm/s', 0, 5)}
          {a.route.map((v, i) => (
            <Vector
              key={i}
              name={'P' + (i + 1)}
              value={v}
              on={(x) => patch({ route: a.route.map((y, j) => (i === j ? x : y)) })}
            />
          ))}
          <button onClick={() => patch({ route: [...a.route, [0, 0, 0]] })}>+ Waypoint</button>
          <button onClick={() => patch({ route: a.route.slice(0, -1) })}>−</button>
        </>
      )}
      <Vector name="XYZ m" value={o.position} on={(position) => change(o, { position })} />
    </>
  )
}
function Chemical() {
  const t = useT(),
    c = useEditor((s) => s.project.training),
    [page, P] = useState(0)
  return (
    <>
      <p>
        {t(
          'Concepts · use supplier SDS for actual substances',
          '개념 학습 · 실제 물질은 공급자 SDS 확인',
        )}
      </p>
      <div className="parts">
        {ghs.map(([en, ko], i) => (
          <div key={en}>
            <img alt={en} src={'/ghs/' + (i + 1) + '.png'} width="48" />
            <p>{t(en, ko)}</p>
          </div>
        ))}
      </div>
      <a href="https://www.osha.gov/hazcom/pictograms" target="_blank" rel="noreferrer">
        OSHA · Public Domain
      </a>
      <h3>SDS · {t('Unverified', '검증 필요')}</h3>
      {text(t('Supplier', '공급자'), c.supplier, (supplier) => update({ supplier }))}
      {text(t('Document / revision', '문서 / 개정일'), c.sds, (sds) => update({ sds }))}
      {sds.map(([en, ko], i) => (
        <button className={page === i ? 'active' : ''} onClick={() => P(i)} key={en}>
          {i + 1} · {t(en, ko)}
        </button>
      ))}
      <p>
        {t('Find this section in the supplier document', '공급자 자료에서 해당 항목 확인')} ·{' '}
        {sds[page][0]}
      </p>
    </>
  )
}
