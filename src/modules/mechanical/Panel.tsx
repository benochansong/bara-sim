import { useTerm } from '../../i18n/terms'
import { useState } from 'react'
import { Check, Num, Choice } from '../../components/Fields'
import { loadScene } from '../../components/PhysicsPanel'
import { add, change, useSelected, batch } from '../../core/project/actions'
import { edit, useEditor, useT } from '../../stores/editor'
import { gears, motors, bearings, links, includes } from './catalog'
import { align, belt, calc, mechanicalLab, omega, pitch, ratio } from './Motion'

export function MechanicalLibrary() {
  const term = useTerm()
  const t = useT()
  return (
    <>
      <details open>
        <summary>{t('Mechanical parts', '기계 부품')}</summary>
        {[gears, ['Shaft', 'Pulley', 'Belt'] as const, bearings, motors, links].map((list, i) => (
          <details key={i} open={!i}>
            <summary>
              {t(
                ['Gears', 'Transmission', 'Bearings', 'Motors', 'Linkage'][i],
                ['기어', '동력 전달', '베어링', '모터', '링크'][i],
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
    </>
  )
}
export function MechanicalLabs() {
  const t = useT()
  return (
    <details open>
      <summary>{t('Mechanical experiments', '기계 실험')}</summary>
      {['Gear ratio', 'Pulley drive', 'Motor load', 'Crank', 'Bearing'].map((x, i) => (
        <button key={x} onClick={() => loadScene(mechanicalLab(i))}>
          {t(x, ['기어비', '풀리 전달', '모터 부하', '크랭크', '베어링'][i])}
        </button>
      ))}
    </details>
  )
}
function Calculator() {
  const [values, update] = useState([120, 10, 1, 2, 20, 40, 1, 500]),
    [mm, toggle] = useState(false),
    t = useT()
  const [rpm, tq, a, b, z1, z2, j, pow] = values,
    q = mm ? 0.001 : 1
  const results = calc(rpm, tq, a * q, b * q, z1, z2, j)
  return (
    <details>
      <summary>{t('Engineering calculator', '공학 계산기')}</summary>
      <Check
        name="mm ⇄ m"
        value={mm}
        on={(v) => {
          toggle(v)
          update(values.map((x, i) => ([2, 3].includes(i) ? x * (v ? 1000 : 0.001) : x)))
        }}
      />
      {[
        'RPM',
        'T · Nm',
        'D₁ ' + (mm ? 'mm' : 'm'),
        'D₂ ' + (mm ? 'mm' : 'm'),
        'Z₁',
        'Z₂',
        'J · kg m²',
        'P · W',
      ].map((k, i) => (
        <Num
          key={k}
          name={k}
          min={0.001}
          value={values[i]}
          on={(v) => update(values.map((x, a) => (a === i ? v : x)))}
        />
      ))}
      {Object.entries({ ...results, 'P/ω Nm': pow / omega(rpm) }).map(([key, x]) => (
        <p key={key}>
          {key}　{+x.toFixed(5)}
        </p>
      ))}
    </details>
  )
}
export function MechanicalPanel({ assembly = false }: { assembly?: boolean }) {
  const { project, selection } = useEditor(),
    o = useSelected(),
    t = useT(),
    [mode, choose] = useState('Concentric')
  if (!o)
    return (
      <>
        <Calculator />
        {t('Select a component', '부품을 선택하세요')}
      </>
    )
  const d = o.drive,
    a = project.objects.find((x) => x.id === d.driver)
  const patch = (v: Partial<typeof d>) => change(o, { drive: { ...d, ...v } })
  const numeric = (
    ...keys: { [K in keyof typeof d]: (typeof d)[K] extends number ? K : never }[keyof typeof d][]
  ) =>
    keys.map((k) => (
      <Num
        key={k}
        name={k}
        min={k === 'teeth' ? 6 : ['rpm', 'torque', 'load', 'tension'].includes(k) ? 0 : 0.001}
        max={k === 'teeth' ? 180 : k === 'pressure' ? 45 : k === 'module' ? 1 : 10000}
        step={k === 'teeth' ? 1 : 0.1}
        value={d[k]}
        on={(v) => patch({ [k]: k === 'teeth' ? Math.round(v) : v })}
      />
    ))
  function group(g: string) {
    edit({ objects: project.objects.map((x) => (selection.includes(x.id) ? { ...x, group: g } : x)) })
  }
  function constrain() {
    if (!a || !o) return
    if (['Fixed', 'Revolute', 'Slider'].includes(mode)) {
      const id = a.id
      edit({
        objects: project.objects.map((x) =>
          x === a
            ? { ...x, physics: { ...x.physics, enabled: true, body: 'Static' } }
            : x === o
              ? {
                  ...x,
                  physics: {
                    ...x.physics,
                    enabled: true,
                    body: 'Dynamic',
                    target: id,
                    joint: mode === 'Slider' ? 'Prismatic' : (mode as 'Fixed' | 'Revolute'),
                  },
                }
              : x,
        ),
      })
    } else change(o, align(a, o, mode))
  }
  return (
    <>
      <h3>{o.name}</h3>
      <label className="spread">
        {t('Driver', '구동 부품')}
        <select value={d.driver} onChange={(e) => patch({ driver: e.target.value })}>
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
      {a && (
        <p>
          RPM × {+ratio(a, o).toFixed(4)}{' '}
          {a.kind === 'Pulley' && o.kind === 'Pulley' && ' · L ' + belt(a, o).length.toFixed(3) + ' m'}
        </p>
      )}
      {assembly ? (
        <>
          <Choice
            name={t('Constraint', '구속')}
            value={mode}
            options={['Concentric', 'Mesh', 'Parallel', 'Distance', 'Fixed', 'Revolute', 'Slider']}
            on={choose}
          />
          {numeric('length')}
          <button disabled={!a} onClick={constrain}>
            {t('Apply constraint', '구속 적용')}
          </button>
          <small>
            {t(
              'Fixed, Revolute and Slider anchor the driver in Rapier. Other modes align once.',
              '고정·회전·슬라이더는 Rapier에서 구동부를 고정합니다. 나머지는 일회 정렬입니다.',
            )}
          </small>
          <button
            onClick={() =>
              change(o, { drive: { ...d, driver: '' }, physics: { ...o.physics, target: '' } })
            }
          >
            {t('Disconnect', '연결 해제')}
          </button>
          <button onClick={() => group(crypto.randomUUID())}>
            {t('Group selected', '선택 그룹화')}
          </button>
          <button onClick={() => group('')}>{t('Ungroup', '그룹 해제')}</button>
          <button onClick={() => batch('isolate')}>{t('Isolate', '단독 표시')}</button>
          <button onClick={() => batch('show')}>{t('Show all', '전체 표시')}</button>
        </>
      ) : (
        <>
          <Check name={t('Enabled', '구동')} value={d.running} on={(running) => patch({ running })} />
          <Check name={t('Reverse', '역회전')} value={d.reverse} on={(reverse) => patch({ reverse })} />
          {!a && numeric('rpm', 'accel', 'decel', 'torque', 'load')}
          {d.load > 100 && <p style={{ color: 'orange' }}>{t('Overload', '과부하')}</p>}
          {includes(gears, o.kind) && (
            <>
              {numeric('teeth', 'module', 'pressure')}
              <p>
                Ø {t('pitch', '피치')} {pitch(o).toFixed(3)} m<br />Ø {t('tip', '이끝')}{' '}
                {((d.teeth + (o.kind === 'Internal Gear' ? -2 : 2)) * d.module).toFixed(3)} m
              </p>
            </>
          )}
          {includes(motors, o.kind) && numeric('watts', 'voltage', 'amps', 'rated')}
          {['Shaft', 'Worm Gear', 'Belt', 'Pulley'].includes(o.kind) && numeric('diameter')}
          {['Shaft', 'Worm Gear', 'Slider Crank', 'Crankshaft', 'Four Bar', 'Connecting Rod'].includes(
            o.kind,
          ) && numeric('length')}
          {o.kind === 'Shaft' && (
            <>
              <Choice
                name="Material"
                value={d.material}
                options={['Steel', 'Aluminium', 'Brass']}
                on={(material) => patch({ material })}
              />
              <p>
                {(
                  ((Math.PI * d.diameter ** 2) / 4) *
                  d.length *
                  (d.material === 'Steel' ? 7850 : d.material === 'Brass' ? 8500 : 2700)
                ).toFixed(2)}{' '}
                kg
              </p>
            </>
          )}
          {o.kind === 'Pulley' && (
            <>
              {numeric('tension')}
              <Check name="Crossed" value={d.cross} on={(cross) => patch({ cross })} />
            </>
          )}
          <Check name={t('Cutaway', '단면')} value={d.cut} on={(cut) => patch({ cut })} />
          <Check name={t('Exploded', '분해도')} value={d.explode} on={(explode) => patch({ explode })} />
          {includes(links, o.kind) && (
            <Check name={t('Motion path', '운동 궤적')} value={d.path} on={(path) => patch({ path })} />
          )}
        </>
      )}
      <small>
        {t(
          'Ideal kinematics · no slip. Tension is metadata. Motor response, temperature and vibration are estimates.',
          '이상 운동학 · 미끄럼 없음. 장력은 기록용입니다. 모터 응답, 온도, 진동은 교육용 근사값입니다.',
        )}
      </small>
      <Calculator />
    </>
  )
}
