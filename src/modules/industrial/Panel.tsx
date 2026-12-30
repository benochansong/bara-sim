import { useTerm } from '../../i18n/terms'
import { useState } from 'react'
import { Vector3 } from 'three'
import { Check, Choice, Num } from '../../components/Fields'
import { loadScene } from '../../components/PhysicsPanel'
import { add, change, useSelected } from '../../core/project/actions'
import { edit, get, set, useEditor, useT } from '../../stores/editor'
import { live, active } from '../../core/simulation/Runtime'
import {
  automation,
  conveyors,
  equipment,
  layout,
  machinery,
  products,
  sensors,
  storage,
  tanks,
} from './catalog'
import { includes, motors } from '../mechanical/catalog'
import { factoryLab } from './Factory'
import type { Item } from '../../core/project/model'
export const factoryTabs = [
  'Factory',
  'Equipment',
  'Production',
  'Conveyor',
  'Automation',
  'Maintenance',
  'Analytics',
]
export function IndustrialLibrary() {
  const expanded = useEditor((s) => s.page === 'industrial')
  const term = useTerm()
  const t = useT()
  return (
    <details open={expanded}>
      <summary>{t('Industrial equipment', '산업 설비')}</summary>
      {[conveyors, machinery, tanks, storage, automation, layout].map((list, i) => (
        <details key={i}>
          <summary>
            {t(
              ['Conveyor', 'Machines', 'Tanks', 'Storage', 'Automation', 'Layout'][i],
              ['컨베이어', '기계', '탱크', '저장', '자동화', '배치'][i],
            )}
          </summary>
          <div className="parts">
            {list.map((k) => (
              <button key={k} onClick={() => add(k)}>
                {term(k)}
              </button>
            ))}
          </div>
        </details>
      ))}
    </details>
  )
}
export function IndustrialLabs() {
  const t = useT()
  return (
    <details open>
      <summary>{t('Industrial experiments', '산업 실험')}</summary>
      {['Belt speed', 'Line efficiency', 'Auto sorting', 'Tank transfer', 'Failure at 8 s'].map(
        (k, i) => (
          <button
            key={k}
            onClick={() => {
              const a = factoryLab(i)
              loadScene(a)
              edit(
                {
                  factory: {
                    ...get().project.factory,
                    auto: true,
                    mixed: i === 2,
                    emergency: false,
                    interval: i === 0 ? 0.25 : 1.2,
                  },
                },
                [a[[1, 3, 4, 0, 3][i]].id],
              )
            }}
          >
            {t(k, ['벨트 속도', '라인 효율', '자동 분류', '탱크 이송', '8초 고장'][i])}
          </button>
        ),
      )}
    </details>
  )
}
export function Emergency() {
  const {
      project: { factory: f },
    } = useEditor(),
    t = useT()
  return (
    <button
      style={{ background: f.emergency ? '#ba2438' : '#622338', color: 'white' }}
      onClick={() => edit({ factory: { ...f, emergency: !f.emergency } })}
    >
      {f.emergency ? t('Release E-stop', '비상 해제') : t('E-stop', '비상 정지')}
    </button>
  )
}
export function IndustrialPanel({ tab }: { tab: string }) {
  const term = useTerm()
  const { project, selection } = useEditor(),
    t = useT(),
    o = useSelected(),
    f = project.factory,
    e = o?.equipment
  const list = project.objects.filter((x) => includes(equipment, x.kind) && !includes(layout, x.kind))
  const [measure, target] = useState('')
  const data = live((s) => s.data),
    factory = active?.factory,
    state = o && factory?.machines.get(o.id),
    other = project.objects.find((x) => x.id === measure)
  const patch = (a: Partial<Item['equipment']>) => {
    if (o && e) change(o, { equipment: { ...e, ...a } })
  }
  const global = (a: Partial<typeof f>) => edit({ factory: { ...f, ...a } })
  function link(k: 'motor' | 'next' | 'branch' | 'source' | 'destination', name: string) {
    return (
      <label className="spread">
        {name}
        <select value={e?.[k]} onChange={(ev) => patch({ [k]: ev.target.value })}>
          <option value="">—</option>
          {project.objects
            .filter(
              (x) =>
                x !== o &&
                (k === 'motor'
                  ? includes(motors, x.kind) || x.kind === 'Industrial Motor'
                  : k === 'next' || k === 'branch'
                    ? list.includes(x)
                    : includes(tanks, x.kind)),
            )
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </select>
      </label>
    )
  }
  type Eq = Item['equipment']
  const nums = (...keys: { [K in keyof Eq]: Eq[K] extends number ? K : never }[keyof Eq][]) =>
    keys.map((k) => (
      <Num
        key={k}
        name={
          k +
          ((
            {
              length: ' m',
              width: ' m',
              height: ' m',
              speed: ' m/s',
              cycle: ' s',
              power: ' kW',
              flow: ' L/s',
              capacity: ' L',
              inlet: ' L/s',
              outlet: ' L/s',
              initial: ' L',
              pressure: ' kPa',
              temperature: ' °C',
              failureAt: ' s',
              hours: ' h',
              schedule: ' h',
            } as Record<string, string>
          )[k] ?? '')
        }
        min={['cycle', 'length', 'width', 'height', 'capacity', 'schedule'].includes(k) ? 0.01 : 0}
        max={10000}
        value={e?.[k] ?? 0}
        on={(v) => patch({ [k]: v })}
      />
    ))
  function wire() {
    const ids = selection.filter((id) => list.some((x) => x.id === id))
    edit({
      objects: project.objects.map((x) => {
        const i = ids.indexOf(x.id)
        return i < 0 ? x : { ...x, equipment: { ...x.equipment, feed: i === 0, next: ids[i + 1] ?? '' } }
      }),
    })
  }
  const faults = list.filter((x) => x.equipment.fault || factory?.machines.get(x.id)?.fault)
  const p = factory?.items[0],
    bottleneck = list
      .filter((x) => !includes(conveyors, x.kind))
      .sort((a, b) => b.equipment.cycle - a.equipment.cycle)[0]
  return (
    <>
      <h3>{t('Virtual control · training', '가상 제어 · 교육용')}</h3>
      {faults.length > 0 && (
        <strong style={{ color: '#ff7788' }}>⚠ {faults.map((x) => x.name).join(', ')}</strong>
      )}
      <div className="spread">
        <span>
          {t('Produced', '생산')} {factory?.output ?? 0}
        </span>{' '}
        <span>OEE {(data.at(-1)?.['OEE %'] ?? 0).toFixed(1)}%</span>
      </div>
      {tab === 'Production' && (
        <>
          <h3>{t('Production control', '생산 제어')}</h3>
          <Check
            name={t('Automatic feed', '자동 투입')}
            value={f.auto}
            on={(auto) => global({ auto })}
          />
          <Check
            name={t('Mixed products', '혼합 제품')}
            value={f.mixed}
            on={(mixed) => global({ mixed })}
          />
          <Choice
            name={t('Product', '제품')}
            options={products}
            value={f.type}
            on={(v) => global({ type: v as typeof f.type })}
          />
          {(['weight', 'size', 'interval', 'ideal', 'defectEvery'] as const).map((k, i) => (
            <Num
              key={k}
              name={['Mass kg', 'Size m', 'Feed s', 'Ideal cycle s', 'Reject every N'][i]}
              min={i === 4 ? 0 : 0.01}
              max={i === 1 ? 4 : 10000}
              value={f[k]}
              on={(v) => global({ [k]: i === 4 ? Math.round(v) : v })}
            />
          ))}
          <button disabled={selection.length < 2} onClick={wire}>
            {t('Link in Ctrl-selection order', 'Ctrl 선택 순서로 연결')}
          </button>
          <h3>{t('Process monitor', '공정 모니터')}</h3>
          {list.map((x) => (
            <button key={x.id} onClick={() => set({ selection: [x.id] })}>
              {x.name} → {list.find((y) => y.id === x.equipment.next)?.name ?? 'END'} ·{' '}
              {factory?.machines.get(x.id)?.count ?? 0}
            </button>
          ))}
          <p>
            {t('Longest station cycle', '최장 처리 공정')} · {bottleneck?.name}
          </p>
          {p && (
            <p>
              #{p.id} {p.type} · {p.weight} kg · {p.size.toFixed(2)} m · {term(p.status)} ·{' '}
              {p.age.toFixed(2)} s · XYZ{' '}
              {p.position
                .toArray()
                .map((v) => v.toFixed(2))
                .join(' / ')}{' '}
              ({t('local', '로컬')})
            </p>
          )}
        </>
      )}
      {!o || !e ? (
        <p>{t('Add or select equipment.', '설비를 추가하거나 선택하세요.')}</p>
      ) : (
        <>
          <h3>
            {o.name} · {state?.fault ? '⚠' : state?.active ? '● ON' : '○ OFF'}
          </h3>
          <Check
            name={t('Equipment enabled', '설비 작동')}
            value={e.enabled}
            on={(enabled) => patch({ enabled })}
          />
          {link('next', t('Next process', '다음 공정'))}
          <Check
            name={t('Product source', '제품 투입점')}
            value={e.feed}
            on={(feed) => patch({ feed })}
          />
          {nums('cycle', 'power')}
          {tab === 'Maintenance' ? (
            <>
              <h3>{t('Training scenario', '교육용 시나리오')}</h3>
              {nums('hours', 'schedule', 'failureAt')}
              <p>
                {e.service
                  ? t('Service', '정비 중')
                  : state?.fault
                    ? t('Failure', '고장')
                    : e.hours + (state?.up ?? 0) / 3600 >= e.schedule
                      ? t('Inspection due', '점검 필요')
                      : t('Normal', '정상')}
              </p>
              <Check name={t('Fault', '고장')} value={e.fault} on={(fault) => patch({ fault })} />
              <Check
                name={t('Maintenance', '정비')}
                value={e.service}
                on={(service) => patch({ service })}
              />
              <button
                onClick={() =>
                  patch({ service: false, fault: false, failureAt: 0, hours: 0, enabled: true })
                }
              >
                {t('Repair & restart', '정비 후 복구')}
              </button>
            </>
          ) : (
            <>
              {nums('length', 'width', 'height')}
              {includes(conveyors, o.kind) && (
                <>
                  {nums('speed')}
                  <Check
                    name={t('Reverse', '역방향')}
                    value={e.reverse}
                    on={(reverse) => patch({ reverse })}
                  />
                </>
              )}
              {(includes(conveyors, o.kind) ||
                ['Industrial Pump', 'Compressor', 'Industrial Fan'].includes(o.kind)) &&
                link('motor', t('Drive motor', '구동 모터'))}
              {o.kind === 'Industrial Motor' && (
                <>
                  <Num
                    name="RPM"
                    min={0}
                    value={o.drive.rpm}
                    on={(rpm) => change(o, { drive: { ...o.drive, rpm } })}
                  />
                  <Num
                    name="Rated RPM"
                    min={1}
                    value={o.drive.rated}
                    on={(rated) => change(o, { drive: { ...o.drive, rated } })}
                  />
                </>
              )}
              {o.kind === 'Sorting Machine' && (
                <>
                  <Choice
                    name="Sensor"
                    options={sensors}
                    value={e.sensor}
                    on={(v) => patch({ sensor: v as Eq['sensor'] })}
                  />
                  {nums('threshold')}
                  {link('branch', t('Match route', '일치 분기'))}
                  <p>
                    {state?.detected ? '●' : '○'} {factory?.rejected ?? 0} / {factory?.sorted ?? 0}
                  </p>
                </>
              )}
              {includes(tanks, o.kind) && (
                <>
                  {nums('capacity', 'initial', 'inlet', 'outlet', 'temperature')}
                  <Check name="Inlet valve" value={e.valve} on={(valve) => patch({ valve })} />
                  <Check
                    name="Outlet valve"
                    value={e.discharge}
                    on={(discharge) => patch({ discharge })}
                  />
                  <Check name="Cutaway" value={e.cut} on={(cut) => patch({ cut })} />
                  <p>
                    {state?.volume.toFixed(2)} L　{state?.pressure.toFixed(1)} kPa
                  </p>
                </>
              )}
              {['Industrial Pump', 'Compressor', 'Industrial Fan'].includes(o.kind) && (
                <>
                  {nums('rpm', 'flow', 'pressure')}
                  {o.kind === 'Industrial Pump' && (
                    <>
                      {link('source', 'From')}
                      {link('destination', 'To')}
                    </>
                  )}
                  <p>
                    {state?.flow.toFixed(2)} L/s　{state?.pressure.toFixed(1)} kPa
                  </p>
                </>
              )}
              <label className="spread">
                {t('Distance', '거리')}
                <select value={measure} onChange={(ev) => target(ev.target.value)}>
                  <option value="">—</option>
                  {project.objects
                    .filter((x) => x !== o)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
              {other && (
                <p>
                  {new Vector3(...o.position).distanceTo(new Vector3(...other.position)).toFixed(3)} m
                </p>
              )}
            </>
          )}
        </>
      )}
      <small>
        {t(
          'Virtual PLC. Estimates use rated kW, RPM scaling and water head. Faults are training inputs.',
          '가상 PLC입니다. 정격 전력, RPM 비율, 물의 수두를 이용한 근사값이며 고장은 교육용 입력입니다.',
        )}
      </small>
    </>
  )
}
