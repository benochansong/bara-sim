import { useMemo, useState } from 'react'
import { LineChart, Line as GraphLine, Tooltip, XAxis, YAxis } from 'recharts'
import { useEditor, useT, set, edit, get } from '../../stores/editor'
import { change, useSelected, select } from '../../core/project/actions'
import { id, blank, type Item, type V } from '../../core/project/model'
import { Num, Check, Vector } from '../../components/Fields'
import { active, live } from '../../core/simulation/Runtime'
import {
  has,
  media,
  materials,
  defaults,
  modes,
  properties,
  paths,
  pipes,
  valves,
  pumps,
  fittings,
  tanks,
  devices,
  boundaries,
  faults,
  sensors,
  sensor,
  type Kind,
  type Line,
  type Fluid,
} from './catalog'
import {
  isPart,
  isCylinder,
  isTank,
  isPipe,
  connect,
  part,
  outlet,
  geometryError,
  capacity,
  route,
  length,
  type Part,
} from './design'
import { measurement } from './engine'
import { powered, compressor } from './calculations'
import { labs, presets, example } from './examples'
import { motors } from '../mechanical/catalog'
import { Analysis } from '../../components/Analysis'
import { colors } from './view'
import { words } from './words'
export const fluidTabs = [
  'Piping',
  'Fluid',
  'Pump',
  'Valve',
  'Hydraulics',
  'Pneumatics',
  'Analysis',
  'Experiment',
]
const useWord = () => {
  const t = useT()
  return (s: string) => t(s, words[s] ?? s)
}
const frame = () =>
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 50)
function lab(i: number) {
  const x = example(i),
    name = [...labs, ...presets][i][0]
  const p = { ...blank(name), objects: x.objects, fluid: x.fluid }
  const { project, saved, past, ko } = get()
  if (
    project !== saved &&
    (saved || past.length) &&
    !confirm(ko ? '미저장 작업을 닫을까요?' : 'Close unsaved work?')
  )
    return
  set({ project: p, selection: [x.selected.id], past: [], future: [], run: 'ready', saved: undefined })
  active?.reset()
  frame()
}
function saveCopy() {
  const p = get().project,
    name = prompt('Project / 프로젝트', p.name + ' copy')?.trim()
  if (name && name.length <= 80) {
    set({ project: { ...p, id: id(), name } })
    import('../../stores/editor').then((m) => m.save())
  }
}
function Pick<T extends string>({
  name,
  value,
  options,
  on,
}: {
  name: string
  value: T
  options: readonly T[]
  on: (x: T) => void
}) {
  const w = useWord()
  return (
    <label className="spread">
      {w(name)}
      <select aria-label={name} value={value} onChange={(e) => on(e.target.value as T)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {w(x)}
          </option>
        ))}
      </select>
    </label>
  )
}
function Target({
  name,
  value,
  on,
  list,
}: {
  name: string
  value: string
  on: (id: string) => void
  list: Item[]
}) {
  const w = useWord()
  return (
    <label className="spread">
      {w(name)}
      <select aria-label={name} value={value} onChange={(e) => on(e.target.value)}>
        <option value="">—</option>
        {list.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  )
}
function addPart(k: Kind) {
  const { project: p } = get(),
    n = p.objects.length,
    o = part(k, [(n % 6) * 1.6 - 3, 1, Math.floor(n / 6) * 1.5])
  o.name = k + ' ' + (n + 1)
  edit({ objects: [...p.objects, o] }, [o.id])
}
export function FluidLibrary({ tab }: { tab: string }) {
  const { ko } = useEditor(),
    w = useWord(),
    t = useT()
  return (
    <>
      <details open>
        <summary>{t('Experiments', '실험')}</summary>
        {labs.map((x, i) => (
          <button key={i} onClick={() => lab(i)}>
            {String(i + 1).padStart(2, '0')}　{x[+ko]}
          </button>
        ))}
      </details>
      <details open={tab === 'Experiment'}>
        <summary>{t('Presets', '예제 프로젝트')}</summary>
        {presets.map((x, i) => (
          <button key={i} onClick={() => lab(i + 8)}>
            {x[+ko]}
          </button>
        ))}
      </details>
      {[boundaries, pipes, fittings, pumps, valves, tanks, devices].map((list, i) => (
        <details
          key={i}
          open={
            (i === 0 && tab === 'Piping') ||
            (i === 3 && tab === 'Pump') ||
            (i === 4 && tab === 'Valve') ||
            (i === 6 && ['Hydraulics', 'Pneumatics'].includes(tab))
          }
        >
          <summary>
            {w(['Boundaries', 'Pipes', 'Fittings', 'Pump', 'Valve', 'Tanks', 'Equipment'][i])}
          </summary>
          <div className="parts">
            {list.map((k) => (
              <button key={k} onClick={() => addPart(k)}>
                {w(k)}
              </button>
            ))}
          </div>
        </details>
      ))}
    </>
  )
}
function Connect() {
  const { selection, project } = useEditor(),
    t = useT(),
    w = useWord(),
    nodes = project.objects.filter(isPart).filter((x) => !isPipe(x)),
    [path, pathTo] = useState<Line['path']>('Straight'),
    [error, warn] = useState('')
  const chosen = selection.map((id) => nodes.find((o) => o.id === id)).filter((x): x is Part => !!x),
    a = chosen[0],
    b = chosen[1]
  function join() {
    try {
      const pipe = connect(a, b, path)
      pipe.name = 'Pipe ' + (project.objects.length + 1)
      const err = geometryError(pipe, new Map(nodes.map((n) => [n.id, n])))
      if (err) throw Error(err)
      edit({ objects: [...project.objects, pipe] }, [pipe.id])
      warn('')
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <>
      <h3>{t('Route pipe', '배관 연결')}</h3>
      <small>
        {t(
          'Pick ports below or Ctrl-select two nodes.',
          '아래 포트를 고르거나 Ctrl로 두 노드를 선택하세요.',
        )}
      </small>
      <Target
        name="Start"
        list={nodes}
        value={a?.id ?? ''}
        on={(x) => set({ selection: x ? [x] : [] })}
      />
      <Target
        name="End"
        list={nodes.filter((x) => x !== a)}
        value={b?.id ?? ''}
        on={(x) => a && set({ selection: x ? [a.id, x] : [a.id] })}
      />
      <Pick name="Path" value={path} options={paths} on={pathTo} />
      <button className="primary" disabled={!a || !b} onClick={join}>
        {t('Connect pipe', '배관 연결')}
      </button>
      {error && <p role="alert">{w(error)}</p>}
    </>
  )
}
export function LinkPanel({ o }: { o: Part }) {
  const { project } = useEditor(),
    p = o.line,
    t = useT(),
    w = useWord()
  const nodes = project.objects.filter(isPart).filter((x) => !isPipe(x)),
    index = new Map(nodes.map((x) => [x.id, x]))
  const patch = (v: Partial<Line>) => change(o, { line: { ...p, ...v } })
  const a = index.get(p.from),
    b = index.get(p.to),
    L = length(route(o, index))
  function snap() {
    const nearest = (point: V, except?: Part) =>
      nodes
        .filter((n) => n !== except)
        .sort(
          (a, b) =>
            Math.hypot(...a.position.map((x, i) => x - point[i])) -
            Math.hypot(...b.position.map((x, i) => x - point[i])),
        )[0]
    const start = nearest(o.position),
      end = nearest([o.position[0] + p.length, o.position[1], o.position[2]], start)
    if (start && end) patch({ from: start.id, to: end.id, diameter: outlet(start) })
  }
  return (
    <>
      <Target name="Start" value={p.from} list={nodes} on={(from) => patch({ from })} />
      <Target name="End" value={p.to} list={nodes} on={(to) => patch({ to })} />
      <button disabled={nodes.length < 2} onClick={snap}>
        {t('Snap to nearest ports', '가까운 포트에 맞춤')}
      </button>
      <Pick name="Path" value={p.path} options={paths} on={(path) => patch({ path })} />
      {geometryError(o, index) && <p role="alert">{w(geometryError(o, index))}</p>}
      <Num
        name={t('Length m', '길이 m')}
        value={L}
        min={0.001}
        on={(length) => {
          if (!b) return patch({ length })
          if (a && L > 0) {
            const scale = length / L
            const move = (v: V) => v.map((x, i) => a.position[i] + (x - a.position[i]) * scale) as V
            edit({
              objects: project.objects.map((x) =>
                x === b
                  ? { ...b, position: move(b.position) }
                  : x === o
                    ? { ...o, line: { ...p, points: p.points.map(move) } }
                    : x,
              ),
            })
          }
        }}
      />
      {p.path === 'Multi-point' && (
        <>
          {p.points.map((v, i) => (
            <div key={i}>
              <Vector
                name={'P' + i}
                value={v}
                on={(value) => patch({ points: p.points.map((x, j) => (i === j ? value : x)) })}
              />
              <button onClick={() => patch({ points: p.points.filter((_, j) => i !== j) })}>
                − P{i}
              </button>
            </div>
          ))}
          <button
            disabled={p.points.length >= 32}
            onClick={() => patch({ points: [...p.points, [0, 2, 0]] })}
          >
            + XYZ
          </button>
        </>
      )}
      <Pick
        name="Material"
        value={p.material}
        options={materials}
        on={(material) => {
          const [roughness, maxPressure, maxTemp] = defaults[materials.indexOf(material)]
          patch({ material, roughness, maxPressure, maxTemp })
        }}
      />
      <small>
        {t(
          'Example limits only. Linked length moves the end node.',
          '허용값은 예시입니다. 연결 길이 변경 시 끝 노드가 이동합니다.',
        )}
      </small>
      <p>
        OD {(p.diameter + 2 * p.wall).toFixed(4)} m　Δh{' '}
        {((b?.position[1] ?? 0) - (a?.position[1] ?? 0)).toFixed(3)} m
      </p>
      {(['wall', 'roughness', 'maxPressure', 'maxTemp'] as const).map((key, i) => (
        <Num
          key={key}
          name={w(key) + [' m', ' mm', ' kPa', ' °C'][i]}
          min={[0.0001, 0, 1, -273][i]}
          step={[0.001, 0.001, 10, 1][i]}
          value={p[key]}
          on={(v) => patch({ [key]: v })}
        />
      ))}
    </>
  )
}
function Sensors({ o }: { o: Part }) {
  const t = useT(),
    w = useWord(),
    list = o.line.sensors,
    values = active?.fluid.values(o) ?? {}
  function update(sensorsList: Line['sensors']) {
    change(o, { line: { ...o.line, sensors: sensorsList } })
  }
  return (
    <details open={list.length > 0}>
      <summary>{t('Virtual sensors', '가상 센서')}</summary>
      {list.map((s) => {
        const m = measurement(s, values),
          patch = (v: Partial<typeof s>) => update(list.map((x) => (s === x ? { ...s, ...v } : x)))
        return (
          <div key={s.id}>
            <input
              aria-label="Sensor name"
              value={s.name}
              maxLength={48}
              onChange={(e) => patch({ name: e.target.value || ' ' })}
            />
            <Pick name="Sensor" options={sensors} value={s.type} on={(type) => patch({ type })} />
            <Check
              name={t('Alternate unit', '단위 변경')}
              value={s.alternate}
              on={(alternate) => patch({ alternate })}
            />
            <Num name={w('Alarm')} value={s.threshold} on={(threshold) => patch({ threshold })} />
            <Num
              name={t('Bias %', '오차 %')}
              value={s.error}
              min={0}
              max={100}
              on={(error) => patch({ error })}
            />
            <div className="spread">
              <strong role={m?.alarm ? 'alert' : undefined}>
                {m ? (m.alarm ? '⚠ ' : '') + m.value.toFixed(4) + ' ' + m.unit : '—'}
              </strong>
              <button onClick={() => update(list.filter((x) => x !== s))}>×</button>
            </div>
          </div>
        )
      })}
      <button
        disabled={list.length >= 32}
        onClick={() =>
          update([
            ...list,
            sensor.parse({
              id: id(),
              name: 'S-' + (list.length + 1),
              type: isTank(o) ? 'Level' : 'Pressure',
            }),
          ])
        }
      >
        {t('Add sensor', '센서 추가')}
      </button>
    </details>
  )
}
function Curve({ o }: { o: Part }) {
  const t = useT(),
    engine = active?.fluid,
    ready = !!engine?.solution
  const data = useMemo(() => (ready ? engine?.curve(o) : []), [engine, ready, o, engine?.graph])
  if (!data?.length) return null
  return (
    <>
      <small>{t('Pump (blue) / system (amber) · L/s → m', '펌프(청색) / 시스템(주황) · L/s → m')}</small>
      <LineChart width={245} height={150} data={data}>
        <XAxis dataKey="Q" />
        <YAxis width={47} />
        <Tooltip contentStyle={{ background: '#102030' }} />
        <GraphLine dataKey="Pump" stroke="#44baff" dot={false} isAnimationActive={false} />
        <GraphLine dataKey="System" stroke="#ffae40" dot={false} isAnimationActive={false} />
      </LineChart>
    </>
  )
}
function Device({ o }: { o: Part }) {
  const { project } = useEditor(),
    w = useWord(),
    t = useT(),
    p = o.line,
    e = o.equipment,
    k = o.kind
  const patch = (v: Partial<Line>) => change(o, { line: { ...p, ...v } })
  const equip = (v: Partial<Item['equipment']>) => change(o, { equipment: { ...e, ...v } })
  function num(key: keyof Line, unit = '', min = 0, max = 1e6, step = 0.1) {
    return (
      <Num
        name={w(key) + ' ' + unit}
        value={p[key] as number}
        min={min}
        max={max}
        step={step}
        on={(v) => patch({ [key]: v })}
      />
    )
  }
  return (
    <>
      <h3>{o.name}</h3>
      {isPipe(o) && <LinkPanel o={o} />}
      {!isPipe(o) && (
        <Vector
          name={t('Port XYZ · m', '포트 XYZ · m')}
          value={o.position}
          on={(position) => change(o, { position })}
        />
      )}
      {num('diameter', 'm', 0.001, 10, 0.005)}
      <button
        onClick={() => {
          const connected = new Set([o.id])
          let prev = -1
          while (connected.size !== prev) {
            prev = connected.size
            for (const x of project.objects.filter(isPart))
              if ([x.id, x.line.from, x.line.to].some((id) => connected.has(id)))
                for (const id of [x.id, x.line.from, x.line.to]) if (id) connected.add(id)
          }
          edit({
            objects: project.objects.map((x) =>
              x.line && connected.has(x.id)
                ? { ...x, line: { ...x.line, diameter: p.diameter, outDiameter: p.diameter } }
                : x,
            ),
          })
        }}
      >
        {t('Match network diameters', '연결망 직경 맞춤')}
      </button>
      {['Reducer', 'Expander'].includes(k) && num('outDiameter', 'm', 0.001, 10, 0.005)}
      {num('k')}
      {(isTank(o) || ['Source', 'Outlet', 'Pressure Boundary'].includes(k) || compressor(o)) &&
        num('pressure', 'kPa(g)', -100)}
      {k === 'Flow Source' && num('flow', 'L/s')}
      {powered(o) && (
        <>
          <Check
            name={t('Start pump', '펌프 가동')}
            value={e.enabled}
            on={(enabled) => equip({ enabled })}
          />
          <Num name="RPM" value={e.rpm} min={0} on={(rpm) => equip({ rpm })} />
          <Target
            name="Motor"
            value={e.motor}
            list={project.objects.filter((x) => has(motors, x.kind) || x.kind === 'Industrial Motor')}
            on={(motor) => equip({ motor })}
          />
          {num('rated', 'RPM', 1)}
          {num('ratedFlow', 'L/s', 0.001)}
          {!compressor(o) && num('head', 'm', 0.001)}
          {num('efficiency', 'η', 0.01, 1, 0.01)}
          <small>{t('Approximate curve · P = Δp Q / η', '교육용 근사 곡선 · P = Δp Q / η')}</small>
          <Curve o={o} />
        </>
      )}
      {has(valves, k) && (
        <>
          {num('opening', '%', 0, 100, 1)}
          <Check
            name={t('Automatic', '자동 제어')}
            value={p.automatic}
            on={(automatic) => patch({ automatic })}
          />
          {num('setpoint', 'kPa')}
        </>
      )}
      {(k === 'Directional Control Valve' || isCylinder(o)) && (
        <Pick
          name="Direction"
          options={['Extend', 'Retract', 'Hold'] as const}
          value={p.direction}
          on={(direction) => patch({ direction })}
        />
      )}
      {isCylinder(o) && (
        <>
          {num('bore', 'm', 0.001, 10, 0.005)}
          {num('rod', 'm', 0, 10, 0.005)}
          {num('stroke', 'm', 0.001)}
          {num('load', 'N')}
          <Target
            name="Rapier +X"
            list={project.objects.filter((x) => x.physics.enabled)}
            value={p.payload}
            on={(payload) => patch({ payload })}
          />
          <small>
            {t(
              'Upstream directional valve overrides local command.',
              '상류 방향제어밸브 명령이 우선합니다.',
            )}
          </small>
        </>
      )}
      {k === 'Hydraulic Motor' && num('displacement', 'cm³/rev', 0.001)}
      {isTank(o) && (
        <>
          <Pick
            name="Shape"
            value={p.shape}
            options={['Cylinder', 'Box'] as const}
            on={(shape) => patch({ shape })}
          />
          {num('radius', 'm', 0.01)}
          {num('height', 'm', 0.01)}
          <p>{capacity(o).toFixed(1)} L</p>
          {k !== 'Air Receiver' && (
            <>
              {(['initial', 'inlet', 'outlet'] as const).map((x, i) => (
                <Num
                  key={x}
                  name={w(x) + (i ? ' L/s' : ' L')}
                  value={e[x]}
                  min={0}
                  on={(v) => equip({ [x]: v })}
                />
              ))}
              {num('low', '%', 0, 100)}
              {num('high', '%', 0, 100)}
            </>
          )}
        </>
      )}
      <Pick
        name="Fault"
        options={faults.filter(
          (_, i) =>
            [
              true,
              isPipe(o),
              isPipe(o),
              powered(o),
              has(valves, k),
              isTank(o),
              isTank(o),
              k === 'Source',
              k === 'Source',
              k.includes('Filter'),
              powered(o),
            ][i],
        )}
        value={p.fault}
        on={(fault) => patch({ fault })}
      />
      <Sensors o={o} />
    </>
  )
}
function Medium() {
  const { project } = useEditor(),
    f = project.fluid,
    w = useWord(),
    t = useT(),
    patch = (p: Partial<Fluid>) => edit({ fluid: { ...f, ...p } })
  return (
    <>
      <Pick
        name="Medium"
        value={f.medium}
        options={media}
        on={(x) => patch(properties(media.indexOf(x)))}
      />
      {(['rho', 'mu', 'temp', 'ambient', 'compressibility', 'cp', 'conductivity'] as const).map(
        (k, i) => (
          <Num
            key={k}
            name={w(k) + ' ' + ['kg/m³', 'Pa·s', '°C', 'Pa', '1/Pa', 'J/kg·K', 'W/m·K'][i]}
            value={f[k]}
            min={i === 2 ? -273 : 1e-12}
            step={i === 1 ? 0.00001 : 0.1}
            on={(v) => patch({ [k]: v })}
          />
        ),
      )}
      <p>ν = μ/ρ = {(f.mu / f.rho).toExponential(4)} m²/s</p>
      <small>
        {t(
          'Constant input properties. Air uses ideal-gas density. Steam and phase change pending.',
          '입력 물성은 상수입니다. 공기는 이상기체 밀도를 사용하며 증기와 상변화는 준비 중입니다.',
        )}
      </small>
    </>
  )
}
export function FluidPanel({ tab }: { tab: string }) {
  const { project, ko } = useEditor(),
    o = useSelected(),
    w = useWord(),
    t = useT(),
    f = project.fluid,
    i = f.lab
  live((s) => s.data)
  const engine = active?.fluid,
    values = o && isPart(o) && engine ? engine.values(o) : {}
  const msg = (s: string) => s.split('|').map(w).join(' · ')
  const filter = project.objects
    .filter(isPart)
    .filter((x) =>
      tab === 'Pump'
        ? powered(x)
        : tab === 'Valve'
          ? has(valves, x.kind)
          : tab === 'Hydraulics'
            ? x.kind.includes('Hydraulic') || x.kind.includes('Directional')
            : tab === 'Pneumatics'
              ? /Air|Pneumatic|Solenoid|Regulator|Directional/.test(x.kind)
              : false,
    )
  return (
    <div className="fluid">
      <h3>{t('1D network · educational', '1차원 배관망 · 교육용')}</h3>
      {engine?.error && <p role="alert">{msg(engine.error)}</p>}
      {engine?.issues.map((s, i) => (
        <p key={i} role="alert">
          ⚠ {msg(s)}
        </p>
      ))}
      <Pick name="View" options={modes} value={f.mode} on={(mode) => edit({ fluid: { ...f, mode } })} />
      {['Pressure', 'Temperature', 'Velocity'].includes(f.mode) ? (
        <div style={{ background: 'linear-gradient(90deg,#3459ff,#079764,#ce2510)', padding: 4 }}>
          0 ⟶ {f.mode === 'Velocity' ? '10 m/s' : f.mode === 'Temperature' ? '120°C' : '500 kPa'}
        </div>
      ) : (
        <small style={{ color: colors[media.indexOf(f.medium)] }}>
          {w(f.medium)} · {t('Flow markers, no CFD', '유동 표시 · CFD 미지원')}
        </small>
      )}
      {engine?.solution && (
        <div className="spread">
          <strong>{Number((values['Flow L/s'] ?? engine.total).toFixed(3))} L/s</strong>
          <strong>{Number((values['Inlet kPa'] ?? 0).toFixed(3))} kPa(g)</strong>
        </div>
      )}
      {tab === 'Analysis' ? (
        <>
          <Analysis />
          {o && isPart(o) && <Curve o={o} />}
        </>
      ) : (
        <>
          {tab === 'Piping' && <Connect />}
          {tab === 'Fluid' && <Medium />}
          {tab === 'Experiment' && (
            <>
              <h3>{[...labs, ...presets][i]?.[+ko]}</h3>
              <p>
                {t(
                  'Choose a lab, edit the selected component and run. Stop restores initial conditions.',
                  '실험을 선택한 뒤 부품 조건을 바꾸고 실행하세요. 정지하면 초기조건으로 돌아갑니다.',
                )}
              </p>
              <p>
                {
                  [
                    t(
                      'Match diameter across ports at fixed Q.',
                      '동일 유량에서 직경을 바꾸고 연결망 직경을 맞추세요.',
                    ),
                    t('Change RPM and compare the intersection.', 'RPM을 바꿔 교점을 비교하세요.'),
                    t('Adjust opening and compare local loss.', '개도율에 따른 국부 손실을 비교하세요.'),
                    t('Set inlet and outlet rates.', '유입·유출량을 변경하세요.'),
                    t(
                      'Edit branch K and sum the outlet flows.',
                      '분기별 K를 바꾸고 유출량을 합산하세요.',
                    ),
                    t(
                      'Switch the directional valve and compare area.',
                      '방향제어밸브를 바꿔 면적을 비교하세요.',
                    ),
                    t('Compare absolute and gauge pressure.', '절대압과 게이지압을 비교하세요.'),
                    t('Change length, material and medium.', '길이·재질·유체를 변경하세요.'),
                  ][i]
                }
              </p>
              <button onClick={saveCopy}>{t('Save as new project', '새 프로젝트로 저장')}</button>
            </>
          )}
          {filter.map((x) => (
            <button key={x.id} onClick={() => select(x.id)}>
              {x.name}
            </button>
          ))}
          {Object.entries(values).map(([k, v]) => (
            <div className="spread" key={k}>
              {w(k)}
              <span>{+v.toPrecision(6)}</span>
            </div>
          ))}
          {o && isPart(o) ? (
            <Device o={o} />
          ) : o &&
            ['Industrial Pump', 'Compressor', 'Water Tank', 'Pressure Tank', 'Pressure Vessel'].includes(
              o.kind,
            ) ? (
            <button onClick={() => change(o, { line: part(o.kind as Kind, o.position).line })}>
              {t('Convert to fluid network', '배관망으로 전환')}
            </button>
          ) : null}
        </>
      )}
      <details open={tab === 'Experiment'}>
        <summary>{t('Equations & limits', '공식 및 적용 범위')}</summary>
        <p>A = πD²/4 · Q = Av · ṁ = ρQ · Re = ρ|v|D/μ</p>
        <p>Δp = (fL/D + K)ρv²/2 + ρgΔh</p>
        <p>
          Re ≤ 2000 → 64/Re
          <br />
          2000–4000 → {t('blend', '보간')}
          <br />
          4000–10⁸ → Swamee–Jain
        </p>
        <p>P = ρgQH / η · F = ΔpA · v = Q/A · V₂ = V₁ + ΔQΔt</p>
        <p>
          {t(
            'Air is isothermal, p(abs) = p(g) + ambient. No shock, heat transfer or safety rating.',
            '공기는 등온 근사, 절대압 = 게이지압 + 대기압. 충격파·열전달·안전 인증 미지원.',
          )}
        </p>
      </details>
    </div>
  )
}
