import { urdf } from './import'
import { useState } from 'react'
import { Vector3 as Vec, Euler } from 'three'
import { useEditor, edit, useT, set } from '../../stores/editor'
import { useSelected, select, change } from '../../core/project/actions'
import type { Item } from '../../core/project/model'
import { active, live } from '../../core/simulation/Runtime'
import { Analysis } from '../../components/Analysis'
import { Vector, Choice, Num, Check } from '../../components/Fields'
import { machines, cell, tools, types, joint, type Robot } from './catalog'
import { create, example, presets } from './examples'
import { base, fk, home, ik, limit, matrix, path, rad, rotation, vec } from './kinematics'
import { blocks, compile } from './program'
export const robotTabs = [
  ['Robot', '로봇'],
  ['Joint', '관절'],
  ['Kinematics', '기구학'],
  ['Motion', '운동'],
  ['Program', '프로그램'],
  ['Automation', '자동화'],
  ['Mobile Robot', '이동 로봇'],
  ['Analysis', '분석'],
  ['Experiment', '실험'],
]
function preset(i: number) {
  const p = example(i)
  set({ run: 'ready' })
  edit({ training: p.training, objects: p.objects, control: p.control, factory: p.factory }, [
    p.objects[0].id,
  ])
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 100)
}
import { useTerm } from '../../i18n/terms'
export function RobotLibrary() {
  const term = useTerm()
  const t = useT(),
    { project: p } = useEditor()
  return (
    <>
      <details open>
        <summary>{t('Robot library', '로봇 라이브러리')}</summary>
        <details>
          <summary>URDF · {t('serial links only', '직렬 링크 전용')}</summary>
          <p>
            {t(
              'XYZ, RPY, axes & limits only. Meshes, transmissions and inertia ignored.',
              'XYZ·RPY·축·제한만 적용. 메시·전달계·관성 제외.',
            )}
          </p>
          <input
            style={{ width: '100%' }}
            type="file"
            accept=".urdf"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file)
                try {
                  const o = urdf(await file.text())
                  edit({ objects: [...p.objects, o] }, [o.id])
                } catch (err) {
                  alert(String(err))
                }
            }}
          />
        </details>
        <div className="parts">
          {machines.map((k, i) => (
            <button
              key={k}
              onClick={() => {
                const o = create(k)
                edit({ objects: [...p.objects, o] }, [o.id])
              }}
            >
              {t(k, ['6축', 'SCARA', '직교', '차동구동', 'AGV', 'AMR', '사용자 로봇'][i])}
            </button>
          ))}
        </div>
      </details>
      <details>
        <summary>{t('Workcell', '작업 셀')}</summary>
        <div className="parts">
          {cell.map((k) => (
            <button
              key={k}
              onClick={() => {
                const o = create(k, [1, 0.5, 0])
                edit({ objects: [...p.objects, o] }, [o.id])
              }}
            >
              {term(k)}
            </button>
          ))}
        </div>
      </details>
      <details open>
        <summary>{t('Presets · replace scene', '예제 · 장면 교체')}</summary>
        {presets.map((k, i) => (
          <button key={k} onClick={() => preset(i)}>
            {term(k)}
          </button>
        ))}
      </details>
      <small>
        {t('Planned', '예정')} · Delta / Polar / Cylindrical / Omni / Mecanum / Collaborative / 4-axis /
        Spherical
      </small>
    </>
  )
}
const labs = [
  'Joint limits',
  'Forward kinematics',
  'Inverse kinematics',
  'Linear path',
  'Pick & place',
  'Palletizing',
  'Obstacle avoidance',
  'AGV navigation',
  'Vision',
  'Cooperation',
  'PLC control',
  'Smart factory',
]
const fmt = (a: number[]) => a.map((x) => x.toFixed(3)).join(' · ')
export function RobotPanel({ tab }: { tab: string }) {
  const t = useT(),
    o = useSelected()
  if (tab === 'Analysis') return <Analysis />
  if (tab === 'Experiment')
    return (
      <>
        {labs.map((x, i) => (
          <details key={x}>
            <summary>
              {i + 1} · {x}
            </summary>
            <p>
              {t(
                [
                  'Jog J2 past limits and check clipping',
                  'Compare J1 rotation with TCP coordinates',
                  'Change XYZ, solve and check residual',
                  'Inspect MOVEL samples against the chord',
                  'Compare grip range and pickup success',
                  'Compare stack height and part size',
                  'Move obstacle and compare travel',
                  'Compare wheel speed and distance',
                  'Change FOV and count detected parts',
                  'Reserve CELL 1 and compare wait',
                  'Toggle I0.0 and inspect I0.3',
                  'Change belt speed and compare cycle time',
                ][i],
                [
                  'J2 한계와 입력 제한 확인',
                  'J1 각도와 TCP 좌표 비교',
                  'XYZ 변경 후 IK 오차 확인',
                  '직선 명령과 궤적 비교',
                  '집기 범위와 성공 여부 비교',
                  '적층 높이와 부품 크기 비교',
                  '장애물 변경 후 이동 거리 비교',
                  '바퀴 속도와 거리 비교',
                  '시야각과 감지 수 비교',
                  '공유 구역과 대기 시간 비교',
                  'I0.0과 I0.3 비교',
                  '벨트 속도와 주기 비교',
                ][i],
              )}
            </p>
            <button onClick={() => preset([0, 0, 0, 2, 2, 6, 8, 7, 2, 9, 10, 11][i])}>
              {t('Reset scene', '장면 초기화')}
            </button>
          </details>
        ))}
        <Analysis />
      </>
    )
  return o?.robot ? (
    <Pendant key={o.id} o={o} r={o.robot} tab={tab} />
  ) : (
    <p>{t('Choose a robot or a preset.', '로봇이나 예제를 선택하세요.')}</p>
  )
}
function Pendant({ o, r, tab }: { o: Item; r: Robot; tab: string }) {
  const { project: p, run } = useEditor(),
    t = useT(),
    [msg, say] = useState(''),
    [frame, F] = useState('Base'),
    [drag, D] = useState(-1)
  live((s) => s.data)
  const engine = active?.robot,
    s = engine?.states.get(o.id),
    q = s?.q ?? home(r),
    f = fk(r, q)
  const patch = (x: Partial<Robot>) => {
    set({ run: 'ready' })
    change(o, { robot: { ...r, ...x } })
    say('')
  }
  const move = (v: number[]) => patch({ joints: r.joints.map((j, i) => ({ ...j, q: limit(j, v[i]) })) })
  const origin =
    frame === 'World'
      ? base(o).invert()
      : frame === 'Tool'
        ? f.m
        : frame === 'Joint'
          ? (f.frames.at(-1) ?? f.m)
          : frame === 'User'
            ? matrix(r.frame, r.rotation)
            : frame === 'Workpiece'
              ? base(o)
                  .invert()
                  .multiply(base(p.objects.find((x) => x.kind === 'Workpiece') ?? o))
              : matrix([0, 0, 0], [0, 0, 0])
  function solve(v: Vec) {
    const next = ik(r, v, q, r.pose ? rotation(r.orientation) : undefined)
    if (next) {
      move(next)
      say('Δ m ' + v.distanceTo(fk(r, next).p).toExponential(2))
    } else say(t('IK failed · check reach / singularity', 'IK 실패 · 도달 범위와 특이점 확인'))
  }
  const code = r.program.split('\n'),
    write = (program: string) => patch({ program })
  const num = (k: keyof Robot, name: string, min = 0.001, max = 10000) => (
    <Num key={k} name={name} min={min} max={max} value={r[k] as number} on={(v) => patch({ [k]: v })} />
  )
  const robots = p.objects.filter((x) => x.robot?.mobile || x.robot?.joints.length)
  const record = () => {
    const name = 'P' + (r.points.length + 1)
    patch({ points: [...r.points, { name, q: r.mobile ? (s?.pos.toArray() ?? o.position) : q }] })
  }
  return (
    <>
      <h3>
        {o.name} · {s?.fault || (s?.done ? 'END' : s?.waiting ? 'WAIT' : run)}
      </h3>
      <small>
        {t(
          'Kinematics · approximate collisions, vision & loads. Virtual training only.',
          '운동학 · 충돌·비전·하중 근사. 가상 교육 전용.',
        )}
      </small>
      <Check
        name={t('Trip / gate open', '비상정지 / 문 열림')}
        value={r.trip}
        on={(trip) => patch({ trip })}
      />
      {!r.joints.length && !r.mobile ? (
        <>
          <Vector name="XYZ m" value={o.position} on={(position) => change(o, { position })} />
          <Vector name="Size m" value={o.scale} min={0.001} on={(scale) => change(o, { scale })} />
          <Num
            name="kg"
            value={o.physics.mass}
            min={0.001}
            on={(mass) => change(o, { physics: { ...o.physics, mass } })}
          />
        </>
      ) : (
        <>
          <div className="bar">
            {(['running', 'paused', 'ready'] as const).map((x, i) => (
              <button
                key={x}
                onClick={() => {
                  if (s) s.paused = false
                  set({ run: x })
                }}
              >
                {t(['Run', 'Pause', 'Stop'][i], ['실행', '일시정지', '정지'][i])}
              </button>
            ))}
            <button
              onClick={() => {
                if (s) {
                  s.single = true
                  s.paused = false
                  set({ run: 'running' })
                } else if (active) {
                  active.robot.stepId = o.id
                  set({ run: 'running' })
                }
              }}
            >
              {t('Step', '단계')}
            </button>
          </div>
          <p style={{ color: '#60dfd1' }}>
            TCP m · {fmt(r.mobile ? (s?.pos.toArray() ?? o.position) : f.p.toArray())}
            <br />
            RX/Y/Z ° ·{' '}
            {fmt(
              new Euler()
                .setFromQuaternion(f.rot)
                .toArray()
                .slice(0, 3)
                .map((x) => Number(x) / rad),
            )}
          </p>
          {msg && <p role="status">{msg}</p>}
          {['Robot', 'Joint', 'Motion'].includes(tab) && (
            <>
              {num('speed', 'm/s')}
              {num('acc', 'm/s²')}
              {r.joints.map((j, i) => {
                const update = (v: Partial<typeof j>) =>
                  patch({ joints: r.joints.map((a, k) => (k === i ? { ...a, ...v } : a)) })
                return (
                  <div key={i}>
                    <Num
                      name={j.name + (j.type === 'Prismatic' ? ' m' : ' °')}
                      value={q[i]}
                      min={j.min}
                      max={j.max}
                      on={(v) => update({ q: limit(j, v) })}
                    />
                    <input
                      type="range"
                      style={{ width: '100%' }}
                      min={j.min}
                      max={j.max}
                      step={0.01}
                      value={q[i]}
                      disabled={j.locked || j.type === 'Fixed'}
                      onChange={(e) => update({ q: +e.target.value })}
                    />
                    {tab === 'Joint' && (
                      <details>
                        <summary>
                          ↳ {j.type} · {j.min} … {j.max}
                        </summary>
                        <input value={j.name} onChange={(e) => update({ name: e.target.value })} />
                        <Choice
                          name="Joint"
                          value={j.type}
                          options={types}
                          on={(type) => update({ type: type as typeof j.type })}
                        />
                        <Check name="Lock" value={j.locked} on={(locked) => update({ locked })} />
                        {(['axis', 'offset', 'twist', 'link'] as const).map((k) => (
                          <Vector
                            key={k}
                            name={k}
                            value={j[k]}
                            on={(v) => {
                              if (k !== 'axis' || Math.hypot(...v)) update({ [k]: v })
                            }}
                          />
                        ))}
                        {(['min', 'max', 'speed', 'acc', 'torque', 'mass', 'damping'] as const).map(
                          (k) => (
                            <Num
                              key={k}
                              name={k}
                              min={k === 'min' ? -10000 : k === 'max' ? j.q : 0.001}
                              max={k === 'min' ? j.q : 10000}
                              value={j[k]}
                              on={(v) => update({ [k]: v })}
                            />
                          ),
                        )}
                        <button
                          onClick={() => patch({ joints: r.joints.filter((x) => x !== j), points: [] })}
                        >
                          − {j.name}
                        </button>
                      </details>
                    )}
                  </div>
                )
              })}
              {tab === 'Joint' && (
                <button
                  disabled={r.joints.length >= 24}
                  onClick={() =>
                    patch({
                      joints: [...r.joints, joint.parse({ name: 'J' + (r.joints.length + 1) })],
                      points: [],
                    })
                  }
                >
                  + Joint
                </button>
              )}
              <Choice
                name="Tool"
                options={tools}
                value={r.tool}
                on={(tool) => patch({ tool: tool as Robot['tool'] })}
              />
              <Vector name="TCP m" value={r.tcp} on={(tcp) => patch({ tcp })} />
              <Check
                name={t('Grip closed', '그리퍼 닫힘')}
                value={s?.closed ?? r.closed}
                on={(closed) => patch({ closed })}
              />
              {num('reach', 'Grip m')}
              {num('capacity', 'Payload kg')}
              <Check name="Joint axes" value={r.axes} on={(axes) => patch({ axes })} />
              <Check name="Reach cloud" value={r.cloud} on={(cloud) => patch({ cloud })} />
            </>
          )}
          {tab === 'Kinematics' && !r.mobile && (
            <>
              <Choice
                name="Frame"
                value={frame}
                options={['World', 'Base', 'Joint', 'Tool', 'User', 'Workpiece']}
                on={F}
              />
              {frame === 'User' && (
                <>
                  <Vector name="Origin m" value={r.frame} on={(frame) => patch({ frame })} />
                  <Vector name="XYZ °" value={r.rotation} on={(rotation) => patch({ rotation })} />
                </>
              )}
              <Vector name="Target m" value={r.target} on={(target) => patch({ target })} />
              <Vector
                name="Base XYZ °"
                value={r.orientation}
                on={(orientation) => patch({ orientation })}
              />
              <Check name="Pose IK" value={r.pose} on={(pose) => patch({ pose })} />
              <button onClick={() => solve(vec(r.target).applyMatrix4(origin))}>
                {t('Solve IK', '역기구학 풀기')}
              </button>
              {p.objects
                .filter((x) => x.kind === 'IK target')
                .map((x) => (
                  <button
                    key={x.id}
                    onClick={() => solve(vec(x.position).applyMatrix4(base(o).invert()))}
                  >
                    {x.name}
                  </button>
                ))}
              <div className="bar">
                {['X', 'Y', 'Z'].flatMap((a, i) =>
                  [-1, 1].map((v) => (
                    <button
                      key={a + v}
                      onClick={() =>
                        solve(
                          f.p
                            .clone()
                            .add(
                              new Vec()
                                .setComponent(i, v)
                                .transformDirection(origin)
                                .multiplyScalar(0.05),
                            ),
                        )
                      }
                    >
                      {a}
                      {v > 0 ? '+' : '−'}
                    </button>
                  )),
                )}
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i}>{fmt(f.m.elements.filter((_, j) => j % 4 === i))}</div>
              ))}
            </>
          )}
          {tab === 'Program' && (
            <>
              <h3>VM · L{s?.vm.pc ?? 0}</h3>
              <textarea
                style={{ width: '100%', background: '#091522', color: '#ade4ff' }}
                rows={9}
                value={r.program}
                onChange={(e) => write(e.target.value)}
              />
              <button
                onClick={() => {
                  try {
                    compile(r.program)
                    say('OK')
                  } catch (e) {
                    say(String(e))
                  }
                }}
              >
                {t('Check syntax', '문법 검사')}
              </button>
              <select value="" onChange={(e) => write((r.program + '\n' + e.target.value).trim())}>
                <option value="">+ Block</option>
                {blocks.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              {code.map((line, i) => (
                <div
                  key={i}
                  draggable
                  onDragStart={() => D(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (drag >= 0) {
                      code.splice(i, 0, ...code.splice(drag, 1))
                      write(code.join('\n'))
                      D(-1)
                    }
                  }}
                  style={{
                    background: s?.vm.pc === i + 1 ? '#215375' : '#142639',
                    margin: 3,
                    padding: 5,
                  }}
                >
                  ⠿ {i + 1} <b style={{ color: '#57dbcb' }}>{line.split(' ')[0]}</b>{' '}
                  {line.split(' ').slice(1).join(' ')}
                </div>
              ))}
              <code>{JSON.stringify(s?.vm.vars)}</code>
            </>
          )}
          {['Program', 'Motion', 'Robot', 'Mobile Robot', 'Kinematics'].includes(tab) && (
            <>
              <h3>{t('Waypoints · local', '경유점 · 로컬')}</h3>
              <button onClick={record}>+ {t('Record', '기록')}</button>
              {r.mobile && (
                <Vector name="World XZ m" value={r.target} on={(target) => patch({ target })} />
              )}
              {r.points.map((a, i) => (
                <div key={i}>
                  {a.name} · {fmt(a.q)}
                  <button
                    onClick={() =>
                      r.mobile
                        ? patch({ points: r.points.map((x) => (x === a ? { ...x, q: r.target } : x)) })
                        : move(a.q)
                    }
                  >
                    {r.mobile ? '← XYZ' : 'Jog'}
                  </button>
                  {!r.mobile && (
                    <button
                      onClick={() => {
                        try {
                          say(path(r, q, a.q).duration.toFixed(2) + ' s')
                        } catch (e) {
                          say(String(e))
                        }
                      }}
                    >
                      Δt
                    </button>
                  )}
                </div>
              ))}
              <svg viewBox="-3 -3 6 6" width="100%" style={{ background: '#0a1627' }}>
                <polyline
                  stroke="#53e5cc"
                  fill="none"
                  strokeWidth=".035"
                  points={s?.points.map((v) => [v.x, v.z].join()).join(' ')}
                />
              </svg>
            </>
          )}
          {['Automation', 'Mobile Robot'].includes(tab) && (
            <>
              {num('wheel', 'Wheel m')}
              {num('track', 'Track m')}
              {num('battery', 'Battery %', 0, 100)}
              {num('wh', 'Wh')}
              {num('priority', 'Priority', 0)}
              {(['resource', 'start', 'stop'] as const).map((k) => (
                <label className="spread" key={k}>
                  {k}
                  <input value={r[k]} onChange={(e) => patch({ [k]: e.target.value.toUpperCase() })} />
                </label>
              ))}
              <h3>LiDAR · {s?.metrics['LiDAR m']?.toFixed(2)} m</h3>
              {num('range', 'm')}
              {num('period', 's')}
              {num('noise', '± m', 0)}
              {num('fov', 'FOV °', 1, 360)}
              <Vector name="Sensor m" value={r.sensor} on={(sensor) => patch({ sensor })} />
              <svg width="100%" viewBox="-110 -110 220 220">
                {s?.rays.map((v, i) => (
                  <line
                    key={i}
                    stroke="#44eacc"
                    x2={0}
                    y2={(-100 * v) / r.range}
                    transform={'rotate(' + (i / 30 - 0.5) * r.fov + ')'}
                  />
                ))}
              </svg>
              <h3>{t('Ideal vision · metadata', '이상적 비전 · 객체 정보')}</h3>
              {s?.vision.map((x) => (
                <div key={x.id} style={{ color: x.color }}>
                  {x.kind} {fmt(engine?.cargo.get(x.id)?.toArray() ?? x.position)} · {x.scale[0]}m
                </div>
              ))}
              <h3>Fleet</h3>
              {r.mobile && (
                <button
                  onClick={() => {
                    const candidates = robots.filter((x) => {
                      const a = engine?.states.get(x.id)
                      return x.robot?.mobile && (!a || a.done) && !a?.fault && x.robot.battery > 10
                    })
                    const score = (x: Item) =>
                      vec(x.position).distanceTo(vec(r.target)) / x.robot!.speed + 100 / x.robot!.battery
                    const winner = candidates.sort((a, b) => score(a) - score(b))[0]
                    if (!winner) {
                      say('No idle AGV')
                      return
                    }
                    set({ run: 'ready' })
                    change(winner, {
                      robot: {
                        ...winner.robot!,
                        points: [{ name: 'DROP', q: r.target }],
                        program: 'MOVEJ DROP',
                      },
                    })
                    select(winner.id)
                  }}
                >
                  {t('Assign XYZ to idle vehicle', '대기 차량에 XYZ 배정')}
                </button>
              )}
              {robots.map((x) => {
                const a = engine?.states.get(x.id)
                return (
                  <button key={x.id} onClick={() => select(x.id)}>
                    {x.name} ·{' '}
                    {a?.fault || (a?.done ? 'END' : a?.waiting ? 'WAIT' : a?.started ? 'RUN' : 'IDLE')}{' '}
                    {a?.battery.toFixed(1)}% · {a?.distance.toFixed(1)}m · {a?.idle.toFixed(1)}s
                  </button>
                )
              })}
              {engine?.events.map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </>
          )}
        </>
      )}
    </>
  )
}
