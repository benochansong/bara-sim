import { useState, useEffect } from 'react'
import { preset as cfdPreset, material as fluidMaterial } from '../../core/cfd/model'
import { convert } from '../../core/multiphysics/units'
import { transfer } from '../../core/fem/transfer'
import { go, edit, set, get, useEditor, useT } from '../../stores/editor'
import { active, live } from '../../core/simulation/Runtime'
import { change, useSelected, download, select } from '../../core/project/actions'
import { type Project, type Item } from '../../core/project/model'
import { component, system, defaults, roles, type System } from '../../core/multiphysics/schema'
import { graph, ports } from '../../core/multiphysics/graph'
import { lab, scenario, names, labs, node } from '../../core/multiphysics/scenarios'
import { study, variables, type Study } from '../../core/multiphysics/study'
import { params } from '../../components/Parameters'
import { Choice, Num } from '../../components/Fields'
import { Analysis } from '../../components/Analysis'
import { Data, Link } from '../../modules/transportation/Panel'
import { unit } from '../../modules/energy/design'
import { create } from '../../modules/robotics/examples'
import { component as building } from '../../modules/building/design'
import { create as aircraft } from '../../modules/aviation/design'
import { car } from '../../modules/transportation/design'
import { prop } from '../../modules/safety/examples'
export const systemTabs =
  'System Component Connection Physics Solver Coupling Control Validation Analysis Experiment'
    .split(' ')
    .map((x, i) => [x, '시스템 부품 연결 물리 솔버 연성 제어 검증 분석 실험'.split(' ')[i]])
const patch = (x: Partial<System>) => {
  set({ run: 'ready' })
  edit({ system: { ...get().project.system, enabled: true, ...x } })
}
function load(p: Project) {
  const { id, name, date } = get().project
  set({ run: 'ready' })
  edit({ ...p, id, name, date }, [p.objects[0].id])
}
export function Library() {
  const p = useEditor((s) => s.project),
    t = useT()
  function add(o: Item) {
    set({ run: 'ready' })
    o.position = [(p.objects.length % 5) * 2.4, 0, Math.floor(p.objects.length / 5) * 2]
    edit({ objects: [...p.objects, o], system: { ...p.system, enabled: true } }, [o.id])
  }
  const more = [
    () => unit('Solar Array', [0, 0, 0]),
    () => unit('ESS Container', [0, 0, 0]),
    () => unit('Busbar', [0, 0, 0]),
    () => create('Six-axis'),
    () => building('Server Rack'),
    () => car('Robotaxi'),
    () => aircraft('Passenger Air Taxi', [0, 0, 0]),
    () => prop('Emergency Stop Button'),
  ]
  return (
    <>
      <details open>
        <summary>{t('Integrated scenarios', '통합 시나리오')}</summary>
        {names.map((x, i) => (
          <button key={x} onClick={() => load(scenario(i))}>
            {t(
              x,
              [
                '스마트팩토리',
                '데이터센터',
                '전기차 모빌리티',
                'UAM 버티포트',
                '고흥 미래 산업도시 · 가상',
              ][i],
            )}
          </button>
        ))}
      </details>
      <details open>
        <summary>{t('Coupling labs · replace scene', '연성 실험 · 장면 교체')}</summary>
        {labs.map((x, i) => (
          <button key={x} onClick={() => load(lab(i))}>
            {t(
              x,
              [
                '전동기',
                '모터와 펌프',
                '유압 구동기',
                '열교환',
                '저항 발열',
                '열팽창',
                '폐루프',
                '태양광과 저장',
                '생산 효율',
                '서버 냉각',
                '로보택시',
                '항공 충전',
                '보존 검증',
                '변수 탐색',
                '미래 도시',
              ][i],
            )}
          </button>
        ))}
      </details>
      <details open>
        <summary>{t('Add components', '부품 추가')}</summary>
        {roles.map((x) => (
          <button key={x} onClick={() => add(node(x, [0, 0, 0]))}>
            + {x}
          </button>
        ))}
        {more.map((fn, i) => (
          <button key={i} onClick={() => add(fn())}>
            + {['PV', 'ESS', 'Bus', 'Robot', 'Server', 'Robotaxi', 'eVTOL', 'E-Stop'][i]}
          </button>
        ))}
      </details>
    </>
  )
}
function Sweep({ o }: { o: Item }) {
  const p = useEditor((s) => s.project),
    solar = !!o.power,
    t = useT(),
    [c, C] = useState<Study>({
      id: o.id,
      variable: solar ? 'count' : 'currentA',
      low: 5,
      high: 30,
      count: 6,
      distribution: 'Grid',
      duration: 1,
      metric: solar ? 'Generated kWh' : 'Output W',
      seed: p.system.seed,
      maxW: 1e6,
      maxPa: 1e7,
      maxC: 200,
      timeout: 2500,
      custom: '5,10,15,20,25,30',
    }),
    [r, R] = useState<ReturnType<typeof study>>(),
    [error, E] = useState('')
  return (
    <>
      <p>
        {t(
          'Isolated coupling or static energy model · bounded samples',
          '독립 연성 또는 고정 부하 에너지 모델 · 제한 표본',
        )}
      </p>
      <Choice
        name="Parameter"
        value={c.variable}
        options={variables}
        on={(x) => C({ ...c, variable: x as Study['variable'] })}
      />
      <Choice
        name="Distribution"
        value={c.distribution}
        options={['Grid', 'Normal', 'Uniform', 'Triangular', 'Custom']}
        on={(distribution) => C({ ...c, distribution })}
      />
      {c.distribution === 'Custom' && (
        <input value={c.custom} onChange={(e) => C({ ...c, custom: e.target.value })} />
      )}
      <Choice
        name="Metric"
        value={c.metric}
        options={[
          'Input W',
          'Output W',
          'Loss W',
          'Cooling W',
          'Pump L/s',
          'Stored J',
          'Peak °C',
          'Generated kWh',
          'Purchase KRW',
          'Import kWh',
          'Stored total kWh',
        ]}
        on={(metric) => C({ ...c, metric })}
      />
      {Object.entries(c).map(
        ([k, x]) =>
          typeof x === 'number' && (
            <Num key={k} name={k} value={x} max={1e12} on={(v) => C({ ...c, [k]: v })} />
          ),
      )}
      <button
        onClick={() => {
          try {
            R(study(p, c))
            E('')
          } catch (err) {
            E(String(err))
            R(undefined)
          }
        }}
      >
        {t('Run sweep', '탐색 실행')}
      </button>
      {error}
      {r && (
        <>
          <Data row={r.stats} />
          <svg viewBox="0 0 240 90" width="100%">
            {r.results.map(({ y, allowed }, j) => (
              <rect
                key={j}
                x={(240 * j) / c.count}
                y={90 - (85 * y) / Math.max(1, ...r.results.map((x) => x.y))}
                height={(85 * y) / Math.max(1, ...r.results.map((x) => x.y))}
                width={220 / c.count}
                fill={allowed ? '#38ccb7' : '#ef8868'}
              />
            ))}
          </svg>
          <button onClick={() => download('study.json', JSON.stringify({ c, r }))}>JSON</button>
          {r.results.map((x, j) => (
            <div key={j}>
              {x.x.toPrecision(4)} → {x.y.toPrecision(5)} {x.allowed ? '✓' : '×'}
            </div>
          ))}
        </>
      )}
    </>
  )
}
function Recording() {
  const u = active?.unified,
    t = useT(),
    p = useEditor((s) => s.project),
    [speed, S] = useState(1),
    [play, P] = useState(false),
    [, tick] = useState(0),
    refresh = () => tick((x) => x + 1)
  useEffect(() => {
    if (!play || !u) return
    const id = setInterval(() => {
      if (u.replay >= u.frames.length - 1) {
        P(false)
        return
      }
      u.replay++
      refresh()
    }, 100 / speed)
    return () => clearInterval(id)
  }, [u, play, speed])
  if (!u)
    return (
      <>
        <p>
          {t(
            'Run or step first. Select a recording filter before starting.',
            '실행 전 기록 범위를 지정한 뒤 실행하세요.',
          )}
        </p>
        <Link
          name="Record"
          items={p.objects}
          value={p.system.record}
          on={(record) => patch({ record })}
        />
        <input
          placeholder="Metric · blank for all"
          value={p.system.series}
          onChange={(e) => patch({ series: e.target.value })}
        />
      </>
    )
  const frame = u.frames[u.replay]
  return (
    <>
      <button
        onClick={() => {
          u.recording = !u.recording
          refresh()
        }}
      >
        {u.recording ? t('End recording', '기록 종료') : t('Start recording', '기록 시작')}
      </button>
      <button
        onClick={() => {
          u.checkpoint('Manual')
          refresh()
        }}
      >
        {t('Checkpoint', '체크포인트')}
      </button>
      <button
        onClick={() =>
          download(
            'history.json',
            JSON.stringify({ frames: u.frames, events: u.events, checkpoints: u.checkpoints }),
          )
        }
      >
        History JSON
      </button>
      <p>
        {u.resumable
          ? t('Coupled state restore', '연성 상태 복구')
          : t('Native solvers · inspect only', '전문 모듈 · 기록 열람만 가능')}
      </p>
      {u.checkpoints.map((x, i) => (
        <div key={i}>
          <button
            disabled={!u.resumable}
            onClick={() => {
              P(false)
              set({ run: 'paused' })
              u.restore(i)
              live.setState({ data: [] })
              refresh()
            }}
          >
            {x.label} · {x.clock.toFixed(2)} s
          </button>{' '}
          Δ {(u.kernel.totals.input - x.kernel.totals.input).toFixed(1)} J
        </div>
      ))}
      <p>
        {u.frames.length} frames · {frame?.time.toFixed(2)} s
      </p>
      {!!u.frames.length && (
        <>
          <input
            type="range"
            min={0}
            max={u.frames.length - 1}
            value={Math.max(u.replay, 0)}
            onChange={(e) => {
              set({ run: 'paused' })
              u.replay = +e.target.value
              refresh()
            }}
          />
          <Num name="Replay ×" min={0.1} max={10} value={speed} on={S} />
          <button
            onClick={() => {
              set({ run: 'paused' })
              if (u.replay >= u.frames.length - 1) u.replay = -1
              P(!play)
            }}
          >
            {play ? 'Ⅱ' : '▶ Replay'}
          </button>
          <button
            onClick={() => {
              P(false)
              u.replay = -1
              refresh()
            }}
          >
            Live
          </button>
          <Data row={frame?.row ?? {}} />
        </>
      )}
      {[...u.events]
        .reverse()
        .slice(0, 40)
        .map((x) => (
          <p key={x.id}>
            {x.time.toFixed(2)} · {x.type} · {x.source.slice(0, 12)} {x.detail}
          </p>
        ))}
    </>
  )
}
export function Panel({ tab }: { tab: string }) {
  const { project: p, run } = useEditor(),
    s = p.system,
    t = useT(),
    o = useSelected() ?? p.objects[0],
    c = o?.coupled,
    u = active?.unified,
    data = live((x) => x.data),
    net = u?.kernel.net ?? graph(p),
    [custom, N] = useState(''),
    [metric, F] = useState('Input W'),
    [other, H] = useState('Pump L/s')
  const cfg = params(system, s, patch),
    editNode = (x: Partial<Item>) => {
      set({ run: 'ready' })
      change(o, x)
    },
    row = u?.metrics ?? {}
  return (
    <>
      <small>{t('Explicit coupling · educational', '명시적 연성 · 교육용')}</small>
      <h3>
        {u?.status ?? run} · {active?.clock.toFixed(3) ?? 0} s
      </h3>
      <div style={{ color: '#ff997d', overflowWrap: 'anywhere' }}>
        {active?.failure || u?.failed || u?.warning}
      </div>
      {net.issues.map((x, i) => (
        <button key={i} onClick={() => select(x.id)}>
          {x.code} · {x.detail}
        </button>
      ))}
      {tab === 'System' && (
        <>
          <strong>{s.scenario}</strong>
          {cfg('enabled split mode variable stopS autoS limit seed')}
          <Num
            name="dt s"
            min={0.001}
            max={0.05}
            step={0.001}
            value={p.world.dt}
            on={(dt) => {
              set({ run: 'ready' })
              edit({ world: { ...p.world, dt } })
            }}
          />
          <Num
            name="Speed ×"
            value={p.world.speed}
            min={0.1}
            max={100}
            on={(speed) => edit({ world: { ...p.world, speed } })}
          />
          <button onClick={() => download('backup.json', JSON.stringify(p))}>
            {t('Backup project', '프로젝트 백업')}
          </button>
          <Data row={row} />
        </>
      )}
      {tab === 'Component' && o && (
        <>
          <h3>{o.name}</h3>
          <small>{o.id}</small>
          {c && (
            <>
              {params(component, c, (x) => editNode({ coupled: { ...c, ...x } }))(
                {
                  Supply: 'voltageV currentA',
                  Motor: 'rpm load efficiency',
                  Gear: 'gearRatio efficiency',
                  Pump: 'rpm resistance valve efficiency',
                  Tank: 'massKg outKgS',
                  Cylinder: 'areaM2',
                  Heater: 'currentA resistanceOhm tempCoeff inletC massKg',
                  Beam: 'lengthM gapMM inletC deltaK massKg',
                  Exchanger: 'inletC deltaK capacityW',
                  Sensor: 'signal min max periodS noise',
                  PID: 'target signal kp ki kd periodS',
                  Drive: 'lagS',
                  Asset: 'massKg',
                }[c.role],
              )}
              <Choice
                name="Material"
                value={c.material}
                options={[...defaults, ...s.materials].map((m) => m.name)}
                on={(material) => editNode({ coupled: { ...c, material } })}
              />
              <label>
                History
                <input
                  value={c.history}
                  onChange={(e) =>
                    editNode({ coupled: { ...c, history: e.target.value.slice(0, 160) } })
                  }
                />
              </label>
            </>
          )}
          {o.building && (
            <Num
              name="kW"
              value={o.building.power}
              min={0}
              on={(power) => editNode({ building: { ...o.building!, power } })}
            />
          )}
          {o.safety && (
            <button onClick={() => editNode({ safety: { ...o.safety!, open: !o.safety!.open } })}>
              E-Stop · {o.safety.open ? 'ON' : 'OFF'}
            </button>
          )}
          <Data row={u?.readings(o.id) ?? {}} />
          {o.coupled && <Data row={u?.kernel.states.get(o.id) ?? {}} />}
        </>
      )}
      {tab === 'Connection' && (
        <>
          <p>OUT → IN · z⁻¹ {t('one step delay', '한 단계 지연')}</p>
          {o &&
            ports(o).map((v) => (
              <p key={v.id}>
                {v.direction} · {v.name} ({v.unit}) {v.carrier || 'Signal'}
              </p>
            ))}
          {s.links.map((x, i) => (
            <div key={i}>
              <button onClick={() => select(x.from)}>
                {x.out} → {x.input} {x.delayed ? 'z⁻¹' : ''}
              </button>
              <button onClick={() => patch({ links: s.links.filter((a) => a !== x) })}>×</button>
            </div>
          ))}
        </>
      )}
      {tab === 'Physics' && (
        <>
          <input placeholder="Custom material" value={custom} onChange={(e) => N(e.target.value)} />
          <button
            disabled={
              !custom.trim() ||
              custom.length > 64 ||
              [...defaults, ...s.materials].some((x) => x.name === custom)
            }
            onClick={() =>
              patch({ materials: [...s.materials, { ...defaults[0], name: custom, source: 'User' }] })
            }
          >
            + Material
          </button>
          {[...s.materials, ...defaults].map((m) => (
            <details key={m.name}>
              <summary>{m.name}</summary>
              <small>
                {m.source} · {m.temperatureC} °C · {m.pressurePa} Pa
              </small>
              {(['density', 'specificHeat', 'alphaMicro'] as const).map((k, j) => (
                <Num
                  key={k}
                  name={['kg/m³', 'J/kgK', 'µ/K'][j]}
                  value={m[k]}
                  min={0.001}
                  on={(v) => {
                    const next = { ...m, [k]: v, source: 'User' }
                    patch({ materials: [...s.materials.filter((x) => x.name !== m.name), next] })
                  }}
                />
              ))}
            </details>
          ))}
        </>
      )}
      {tab === 'Solver' && (
        <>
          {cfg('iterations tolerance')}
          <Data
            row={{
              'Wall s': u?.wall,
              'Step s': u?.stepSize,
              Iterations: row.Iterations,
              'Residual W': row['Residual W'],
            }}
          />
          {[...(u?.scheduler.stats ?? [])].map(([name, x]) => (
            <div key={name}>
              <strong>{name}</strong>
              <Data row={{ calls: x.calls, ms: x.ms, Hz: x.dt ? 1 / x.dt : undefined }} />
            </div>
          ))}
        </>
      )}
      {tab === 'Coupling' && (
        <>
          {u &&
            Array.from(u.kernel.bus.data)
              .filter(([, r]) => ['ΔPa', 'N', '°C'].includes(r.unit))
              .map(([key, r]) => (
                <button
                  key={key}
                  onClick={() => {
                    edit({ fem: transfer(r) })
                    go('fem')
                  }}
                >
                  FEM · {key.slice(-14)} · {r.value.toPrecision(4)} {r.unit} →{' '}
                  {r.unit === 'N' ? 'Bar +X' : r.unit === '°C' ? 'Fixed bar · 20°C' : 'Block −X'}
                </button>
              ))}
          {u &&
            Array.from(u.kernel.bus.data)
              .filter(([, r]) => ['L/s', 'm³/s'].includes(r.unit) && r.value > 0)
              .map(([key, r]) => (
                <button
                  key={key}
                  onClick={() => {
                    const base = cfdPreset(21),
                      water = fluidMaterial(1)
                    edit({
                      cfd: {
                        ...base,
                        ...water,
                        speed: 0,
                        massFlow: water.rho * convert(r.value, r.unit, 'm³/s'),
                        origin: key + ' · ' + r.time + ' s',
                      },
                    })
                    go('cfd')
                  }}
                >
                  CFD · {key.slice(-12)} · {r.value.toPrecision(4)} {r.unit} →{' '}
                  {t('Water inlet', '물 유입')}
                </button>
              ))}
          {net.sorted.map((x) => (
            <div key={x.id}>
              <button onClick={() => select(x.id)}>{x.name}</button>
              <Data row={u?.kernel.states.get(x.id) ?? {}} />
            </div>
          ))}
          <Data row={row} />
        </>
      )}
      {tab === 'Control' && <Recording />}
      {tab === 'Validation' && (
        <>
          <p>
            {t(
              'Graph energy and tank mass · grid residual separate',
              '연성 그래프 에너지 및 탱크 질량 · 계통 잔차 별도',
            )}
          </p>
          <Data
            row={Object.fromEntries(
              Object.entries(row).filter(([k]) => / J|kg|Residual|Loss|Unserved|trip|Interlock/.test(k)),
            )}
          />
        </>
      )}
      {tab === 'Analysis' && (
        <>
          <button onClick={() => download('system.json', JSON.stringify({ data, events: u?.events }))}>
            JSON
          </button>
          {[metric, other].map((k, i) => (
            <div key={i}>
              <Choice
                name={i ? 'B' : 'A'}
                value={k}
                on={i ? H : F}
                options={[...new Set([k, ...Object.keys(row)])]}
              />
              <Trace data={data} name={k} />
            </div>
          ))}
          <Analysis />
        </>
      )}
      {tab === 'Experiment' && o && <Sweep key={o.id} o={o} />}
    </>
  )
}
function Trace({ data, name }: { data: Record<string, number>[]; name: string }) {
  const a = data
      .slice(-200)
      .map((x) => x[name])
      .filter(Number.isFinite),
    lo = Math.min(...a),
    hi = Math.max(...a)
  if (!a.length) return null
  return (
    <svg viewBox="0 0 240 70" width="100%">
      <text fill="#95bad1" y={13} fontSize="11">
        {lo.toPrecision(4)} … {hi.toPrecision(4)} · t (s)
      </text>
      <polyline
        fill="none"
        stroke="#53ddcc"
        points={a
          .map((v, i) => [(i * 239) / a.length, 64 - (45 * (v - lo)) / (hi - lo || 1)].join(','))
          .join(' ')}
      />
    </svg>
  )
}
