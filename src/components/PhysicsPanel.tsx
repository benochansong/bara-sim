import { useEditor, useT, edit, set, get } from '../stores/editor'
import { active, live } from '../core/simulation/Runtime'
import { experiment } from '../core/physics/experiments'
import { bodies, joints, shapes, type Item } from '../core/project/model'
import { change, useSelected } from '../core/project/actions'
import { Check, Choice, Num, Vector } from './Fields'
export function loadScene(objects: Item[]) {
  set({ run: 'ready' })
  active?.reset()
  edit(
    {
      objects,
      factory: { ...get().project.factory, emergency: false },
      world: {
        ...get().project.world,
        enabled: true,
        gravityOn: true,
        gravity: [0, -9.81, 0],
        speed: 1,
      },
    },
    [objects[0].id],
  )
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 50)
}
export function Experiments() {
  const t = useT()
  return (
    <details>
      <summary>{t('Physics experiments', '물리 실험')}</summary>
      {['Free fall', 'Collision', 'Friction', 'Elastic', 'Torque'].map((x, i) => (
        <button key={x} onClick={() => loadScene(experiment(i))}>
          {t(x, ['자유 낙하', '충돌', '마찰', '탄성 충돌', '토크'][i])}
        </button>
      ))}
    </details>
  )
}
export function Controls() {
  const { project } = useEditor(),
    w = project.world,
    t = useT(),
    ready = live((s) => s.loaded)
  return (
    <>
      <button disabled={!ready} onClick={() => active?.single()}>
        {t('Step', '한 단계')}
      </button>
      <button
        onClick={() => {
          active?.reset()
          set({ run: 'ready' })
        }}
      >
        {t('Reset', '초기화')}
      </button>
      <select
        aria-label="Speed"
        value={w.speed}
        onChange={(e) => edit({ world: { ...w, speed: +e.target.value } })}
      >
        {[...new Set([0.1, 0.25, 0.5, 1, 2, 4, 5, 10, 100, w.speed])].map((v) => (
          <option key={v} value={v}>
            {v}×
          </option>
        ))}
      </select>
    </>
  )
}
export function PhysicsPanel() {
  const { project } = useEditor(),
    w = project.world,
    t = useT(),
    o = useSelected(),
    p = o?.physics
  function world(patch: Partial<typeof w>) {
    edit({ world: { ...w, ...patch } })
  }
  function patch(a: Partial<Item['physics']>) {
    if (o && p) change(o, { physics: { ...p, ...a } })
  }
  return (
    <>
      <details open={!o}>
        <summary>{t('World settings', '물리 환경')}</summary>
        <Check
          name={t('Physics enabled', '물리 활성화')}
          value={w.enabled}
          on={(enabled) => world({ enabled })}
        />
        <Check
          name={t('Gravity', '중력')}
          value={w.gravityOn}
          on={(gravityOn) => world({ gravityOn })}
        />
        <Vector name="g · m/s²" value={w.gravity} on={(gravity) => world({ gravity })} />
        <Num name="Δt · s" min={0.001} max={0.05} step={0.001} value={w.dt} on={(dt) => world({ dt })} />
        {['Colliders', 'Center', 'Velocity', 'Force', 'Gravity', 'Joints', 'Contacts'].map((k, i) => (
          <Check
            key={k}
            name={t(k, ['충돌체', '질량 중심', '속도', '힘', '중력 벡터', '관절', '접촉점'][i])}
            value={w.debug.includes(k)}
            on={(v) => world({ debug: v ? [...w.debug, k] : w.debug.filter((x) => x !== k) })}
          />
        ))}
      </details>
      {o && p && (
        <>
          <h3>{o.name}</h3>
          <Check name={t('Rigid body', '강체')} value={p.enabled} on={(enabled) => patch({ enabled })} />
          <fieldset disabled={!p.enabled}>
            <Choice
              name={t('Body', '유형')}
              options={bodies}
              value={p.body}
              on={(v) => patch({ body: v as typeof p.body })}
            />
            <Check
              name={t('Mass from density', '밀도로 질량 계산')}
              value={p.byDensity}
              on={(byDensity) => patch({ byDensity })}
            />
            {p.byDensity ? (
              <Num
                name="Density kg/m³"
                min={0.001}
                value={p.density}
                on={(density) => patch({ density })}
              />
            ) : (
              <Num name="Mass kg" min={0.001} value={p.mass} on={(mass) => patch({ mass })} />
            )}
            {(['friction', 'bounce', 'gravityScale', 'damping', 'angularDamping'] as const).map(
              (k, i) => (
                <Num
                  key={k}
                  name={t(k, ['마찰', '반발', '중력 배율', '선형 감쇠', '각 감쇠'][i])}
                  min={i === 2 ? -100 : 0}
                  max={i === 1 ? 1 : 100}
                  value={p[k]}
                  on={(v) => patch({ [k]: v })}
                />
              ),
            )}
            <small>{t('One friction coefficient for rest and motion', '정지·운동 마찰계수 공용')}</small>
            <div className="parts">
              {['Ice', 'Normal', 'Grip', 'Elastic'].map((x, i) => (
                <button
                  key={x}
                  onClick={() => patch({ friction: [0.01, 0.5, 2, 0.1][i], bounce: i === 3 ? 1 : 0.1 })}
                >
                  {t(x, ['얼음', '일반', '고마찰', '탄성'][i])}
                </button>
              ))}
            </div>
            <Vector name="v · m/s" value={p.velocity} on={(velocity) => patch({ velocity })} />
            <Vector name="ω · rad/s" value={p.spin} on={(spin) => patch({ spin })} />
            <details open>
              <summary>{t('Force control', '외력 제어')}</summary>
              <Vector name="F · N / N·s" value={p.force} on={(force) => patch({ force })} />
              <Vector name="τ · N·m / N·m·s" value={p.torque} on={(torque) => patch({ torque })} />
              <div className="parts">
                {['Force', 'Impulse', 'Torque', 'Torque impulse', 'Clear'].map((x, i) => (
                  <button
                    disabled={p.body !== 'Dynamic' || !w.enabled}
                    key={x}
                    onClick={() => {
                      if (get().run === 'ready') set({ run: 'paused' })
                      active?.ensure()?.apply(o.id, x)
                    }}
                  >
                    {t(x, ['힘', '충격량', '토크', '각충격량', '힘 초기화'][i])}
                  </button>
                ))}
              </div>
            </details>
            <details>
              <summary>{t('Collision', '충돌 설정')}</summary>
              <Check
                name={t('Collision enabled', '충돌 활성화')}
                value={p.collision}
                on={(collision) => patch({ collision })}
              />
              <Choice
                name="Collider"
                options={shapes}
                value={p.shape}
                on={(v) => patch({ shape: v as typeof p.shape })}
              />
              {(['size', 'group', 'mask'] as const).map((k, i) => (
                <Num
                  key={k}
                  name={k}
                  min={[0.001, 1, 0][i]}
                  max={65535}
                  step={i ? 1 : 0.1}
                  value={p[k]}
                  on={(v) => patch({ [k]: i ? Math.round(v) : v })}
                />
              ))}
            </details>
            <details>
              <summary>
                {t('Joint', '관절')} · {p.target ? '●' : '—'}
              </summary>
              <label className="spread">
                {t('Connect', '연결')}
                <select value={p.target} onChange={(e) => patch({ target: e.target.value })}>
                  <option value="">—</option>
                  {project.objects
                    .filter((x) => x !== o && x.physics.enabled)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
              <Choice
                name="Joint"
                options={joints}
                value={p.joint}
                on={(v) => patch({ joint: v as typeof p.joint })}
              />
              <Vector name="Axis" value={p.axis} on={(axis) => patch({ axis })} />
              <Check name="Limits · rad / m" value={p.limit} on={(limit) => patch({ limit })} />
              {(['low', 'high', 'length', 'stiffness'] as const).map((k, i) => (
                <Num
                  key={k}
                  name={k}
                  min={i > 1 ? 0.001 : -100}
                  value={p[k]}
                  on={(v) => patch({ [k]: v })}
                />
              ))}
            </details>
          </fieldset>
        </>
      )}
    </>
  )
}
