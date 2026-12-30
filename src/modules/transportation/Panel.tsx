import { useEffect, useMemo, useState } from 'react'
import { edit, get, set, useEditor, useT } from '../../stores/editor'
import { change, select, useSelected, download } from '../../core/project/actions'
import { id, type Item, type V } from '../../core/project/model'
import { active, live } from '../../core/simulation/Runtime'
import { Check, Choice, Num, Vector } from '../../components/Fields'
import { Analysis } from '../../components/Analysis'
import {
  has,
  vehicles,
  roads,
  facilities,
  chargers,
  junctions,
  extras,
  cameras,
  services,
  modes,
  parts,
  policy,
  mobility,
  vehicle,
  station,
  request,
  type Kind,
  type Mobility,
  type Car,
  type Trip,
} from './catalog'
import { car, road, addItem, part, example, names, korean } from './design'
import { geo } from './geo'
import { isLink, isNode, Network } from './network'
import { isCar, soc, occupants, cargo } from './fleet'
import { keys } from './engine'
import { angles, stopping, range, mps, friction, business, minutes, loads } from './dynamics'
export const transportTabs = [
  ['Vehicle', '차량'],
  ['Road', '도로'],
  ['Traffic', '교통'],
  ['Electric Vehicle', '전기차'],
  ['Autonomous', '자율주행'],
  ['Sensor', '센서'],
  ['Mobility', '모빌리티'],
  ['Logistics', '물류'],
  ['Fleet', '관제'],
  ['Charging', '충전'],
  ['Analysis', '분석'],
  ['Experiment', '실험'],
]
const config = (v: Partial<Mobility>) => edit({ mobility: { ...get().project.mobility, ...v } })
const frame = () =>
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 70)
function load(i: number) {
  const { objects, mobility, control, training, world, factory, fluid } = example(i)
  set({ run: 'ready' })
  edit({ objects, mobility, control, training, world, factory, fluid }, [objects[0].id])
  frame()
}
const f = (v: number) => Number(v.toFixed(3))
export function Data({ row }: { row: Record<string, number | undefined> }) {
  return (
    <dl>
      {Object.entries(row).map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v === undefined ? '—' : f(v)}</dd>
        </div>
      ))}
    </dl>
  )
}
export function DriveKeys() {
  const t = useT(),
    c = useEditor((s) => s.project.mobility)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const s = get(),
        k = e.key.toLowerCase()
      if (e.type === 'keyup') {
        keys.delete(k)
        return
      }
      if (
        e.ctrlKey ||
        s.modal ||
        (e.target as HTMLElement).matches('input,textarea,select') ||
        !['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'r', ' ', 'c'].includes(k)
      )
        return
      if (k === 'c') {
        if (!e.repeat)
          config({ camera: cameras[(cameras.indexOf(get().project.mobility.camera) + 1) % 5] })
        return
      }
      if (s.run !== 'running') return
      e.preventDefault()
      keys.add(k)
    }
    const clear = () => keys.clear()
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('blur', clear)
    return () => {
      clear()
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('blur', clear)
    }
  }, [])
  return <button onClick={() => config({ split: !c.split })}>{t('Map', '지도')}</button>
}
export function TransportLibrary() {
  const { project: p, selection } = useEditor(),
    t = useT(),
    [pos, P] = useState<V>([0, 0, 0])
  function add(k: Kind) {
    const nodes = p.objects.filter(isNode).filter((x) => selection.includes(x.id))
    const items =
      (roads as readonly string[]).includes(k) && nodes.length === 2
        ? [road(nodes[0], nodes[1], k as (typeof roads)[number])]
        : addItem(k, p.objects, pos)
    edit({ objects: [...p.objects, ...items] }, [items.at(-1)!.id])
    P([pos[0], pos[1], pos[2] + 10])
    frame()
  }
  return (
    <>
      <details>
        <summary>{t('Placement / map import', '배치 / 지도 가져오기')}</summary>
        <Vector name="XYZ m" value={pos} on={P} />
        <p>GeoJSON LineString · CSV lon,lat</p>
        <input
          type="file"
          style={{ width: '100%' }}
          accept=".geojson,.csv"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file)
              try {
                const map = geo(await file.text(), file.name.endsWith('.csv'))
                edit(
                  {
                    objects: [...p.objects, ...map.objects],
                    mobility: { ...p.mobility, geo: map.origin, source: file.name },
                  },
                  [map.objects[0].id],
                )
                frame()
              } catch {
                alert(t('Invalid local road data', '지역 도로 데이터 오류'))
              }
          }}
        />
        <p>
          {p.mobility.source} {p.mobility.geo?.join(', ')} ·{' '}
          {t('Missing attributes use defaults', '누락 속성은 예시값 적용')}
        </p>
      </details>
      {[vehicles, roads, junctions, facilities, chargers, extras].map((group, i) => (
        <details key={i}>
          <summary>
            {t(
              ['Vehicles', 'Roads', 'Junctions', 'Facilities', 'Chargers', 'Objects'][i],
              ['차량', '도로', '교차로', '시설', '충전소', '주변 객체'][i],
            )}
          </summary>
          {group.map((k) => (
            <button key={k} onClick={() => add(k)}>
              + {k}
            </button>
          ))}
        </details>
      ))}
      <details open>
        <summary>{t('Presets · replace scene', '예제 · 장면 교체')}</summary>
        {names.map((name, i) => (
          <button key={name} onClick={() => load(i)}>
            {t(name, korean[i])}
          </button>
        ))}
      </details>
    </>
  )
}
export function DispatchMap() {
  const { project: p, selection } = useEditor(),
    g = useMemo(() => new Network(p.objects), [p.objects]),
    e = active?.transport
  live((s) => s.data)
  const points = [...g.nodes.values()],
    cars = p.objects.filter(isCar),
    positions = cars.map((a) => e?.states.get(a.id)?.pos.toArray() ?? a.position)
  const coords = [...points.map((a) => a.position), ...positions],
    x = coords.map((v) => v[0]),
    z = coords.map((v) => v[2]),
    w = Math.max(35, Math.max(0, ...x) - Math.min(0, ...x) + 20),
    h = Math.max(28, Math.max(0, ...z) - Math.min(0, ...z) + 20),
    unit = Math.max(w / 150, h / 80, 1)
  return (
    <svg
      viewBox={[Math.min(0, ...x) - 10, Math.min(0, ...z) - 10, w, h].join(' ')}
      style={{ height: '36%', background: '#091622', borderBottom: '1px solid #284966' }}
    >
      {g.edges
        .filter((a) => !a.reverse)
        .map((a) => (
          <polyline
            key={a.o.id}
            onClick={() => select(a.o.id)}
            points={a.curve
              .getPoints(24)
              .map((v) => v.x + ',' + v.z)
              .join(' ')}
            fill="none"
            stroke={selection.includes(a.o.id) ? '#efffff' : '#405472'}
            strokeWidth={3 * unit}
          />
        ))}
      {points.map((a) => (
        <g
          key={a.id}
          onClick={() => select(a.id)}
          transform={'translate(' + a.position[0] + ' ' + a.position[2] + ')'}
        >
          <circle r={unit * 1.8} fill={e?.lights.get(a.id)?.[0] === 'Red' ? '#f85b66' : '#41c6bc'} />
          <text y={-3 * unit} fontSize={2.4 * unit} textAnchor="middle" fill="white">
            {a.name}
          </text>
        </g>
      ))}
      {cars.map((a, i) => {
        const v = positions[i],
          s = e?.states.get(a.id)
        return (
          <g key={a.id} onClick={() => select(a.id)}>
            {selection.includes(a.id) && (
              <polyline
                fill="none"
                stroke="#40cffe"
                strokeWidth={unit * 0.7}
                points={s?.trace.map((x) => x.x + ',' + x.z).join(' ')}
              />
            )}
            <path
              fill={s?.fault ? '#f6594e' : selection.includes(a.id) ? '#ffff90' : a.color}
              transform={
                'translate(' +
                v[0] +
                ' ' +
                v[2] +
                ') rotate(' +
                ((s?.yaw ?? 0) * 180) / Math.PI +
                ') scale(' +
                unit +
                ')'
              }
              d="M3 0L-2 -1.4V1.4Z"
            />
          </g>
        )
      })}
    </svg>
  )
}
export function Link({
  name,
  value,
  items,
  on,
}: {
  name: string
  value: string
  items: Item[]
  on: (x: string) => void
}) {
  return (
    <label className="spread">
      {name}
      <select style={{ maxWidth: 163 }} value={value} onChange={(e) => on(e.target.value)}>
        <option value="">—</option>
        {items.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name} · {o.id.slice(0, 4)}
          </option>
        ))}
      </select>
    </label>
  )
}
function numeric<T extends object>(a: T, patch: (v: Partial<T>) => void) {
  return (k: keyof T, label = String(k), min = 0, max = 1e7, step = 0.1) => (
    <Num
      key={String(k)}
      name={label}
      value={a[k] as number}
      min={min}
      max={max}
      step={step}
      on={(v) => patch({ [k]: step === 1 ? Math.round(v) : v } as Partial<T>)}
    />
  )
}
function VehiclePanel({ o, c, tab }: { o: Item; c: Car; tab: string }) {
  const { project: p } = useEditor(),
    t = useT(),
    nodes = p.objects.filter(isNode),
    m = p.mobility,
    s = active?.transport.states.get(o.id)
  const update = (v: Partial<Car>) => change(o, { transit: { car: { ...c, ...v } } }),
    num = numeric(c, update)
  const [decel, D] = useState(5),
    [k, K] = useState<string>('Motor')
  const v = mps(c.initial),
    a = angles(c, c.steer),
    b = stopping(v, decel, c.reaction),
    env = loads(c, v, c.mass + c.load, (m.slope * Math.PI) / 180, m.wind),
    energy = (c.capacity * c.health * c.soc) / 100
  return (
    <>
      <h3>
        {o.name} · {s?.fault || s?.phase || c.mode}
      </h3>
      {(s?.warning || s?.fault) && <p style={{ color: '#ff9959' }}>{s.fault || s.warning}</p>}
      <div style={{ background: '#0a1929', padding: 10, color: '#55ddce', fontSize: 16 }}>
        {f((s?.d.v ?? v) * 3.6)} km/h · {c.reverse ? 'R' : c.park ? 'P' : 'D'}{' '}
        {c.ev && f(s ? soc(s) : c.soc) + '%'}
        <br />
        <small>
          {f(s?.d.metrics.RPM ?? 0)} RPM · {f(s?.d.metrics['Motor kW'] ?? 0)} kW · {f(s?.d.angle ?? 0)}°
        </small>
      </div>
      <Choice
        name={t('Drive', '운전')}
        options={modes}
        value={c.mode}
        on={(mode) => update({ mode: mode as Car['mode'] })}
      />
      <Choice
        name={t('Camera', '카메라')}
        options={cameras}
        value={m.camera}
        on={(camera) => config({ camera: camera as Mobility['camera'] })}
      />
      <Link
        name={t('Origin', '출발')}
        value={c.origin}
        items={nodes}
        on={(origin) => update({ origin })}
      />
      <Link
        name={t('Destination', '도착')}
        value={c.destination}
        items={nodes}
        on={(destination) => update({ destination })}
      />
      {num('target', 'Target km/h', 0, 500)}
      {tab === 'Vehicle' && (
        <>
          <p>
            {t(
              'Manual · ↑ drive ↓ brake ← → steer R reverse Space brake C view',
              '수동 · ↑ 가속 ↓ 제동 ← → 조향 R 후진 스페이스 제동 C 시점',
            )}
          </p>
          {num('initial', 'Initial km/h', 0, 500)}
          {num('throttle', 'Throttle %', 0, 100)}
          {num('brake', 'Brake %', 0, 100)}
          {num('steer', 'Steer °', -65, 65)}
          <Check name="Reverse" value={c.reverse} on={(reverse) => update({ reverse })} />
          <Check name="Parking brake" value={c.park} on={(park) => update({ park })} />
          <details>
            <summary>{t('Vehicle engineering', '자동차공학')}</summary>
            {(
              [
                'mass',
                'base',
                'length',
                'width',
                'height',
                'track',
                'radius',
                'cg',
                'inertia',
                'maxSpeed',
                'maxAcc',
                'brakeForce',
                'grip',
                'area',
                'spring',
                'response',
                'look',
                'ratio',
              ] as const
            ).map((k, i) =>
              num(
                k,
                [
                  'Mass kg',
                  'Wheelbase m',
                  'Length m',
                  'Width m',
                  'Height m',
                  'Track m',
                  'Radius m',
                  'CG m',
                  'I kg m²',
                  'Max km/h',
                  'Max m/s²',
                  'Braking N',
                  'μ',
                  'Area m²',
                  'Spring N/m',
                  'Steer °/s',
                  'Lookahead m',
                  'Gear ratio',
                ][i],
                0.001,
                k === 'maxSpeed' ? 500 : 1e7,
              ),
            )}
            {num('load', 'Load kg')}
            {num('force', 'Drive N')}
            {num('damper', 'Damper Ns/m')}
            {num('rolling', 'Crr')}
            {num('cd', 'Cd')}
            {num('limit', 'Steer limit °', 0.01, 65)}
            {num('bias', 'Front brake %', 0, 100)}
            <Choice
              name="Steering"
              options={vehicle.shape.steering.removeDefault().options}
              value={c.steering}
              on={(steering) => update({ steering: steering as Car['steering'] })}
            />
            <Choice
              name="Suspension ≈"
              options={vehicle.shape.suspension.removeDefault().options}
              value={c.suspension}
              on={(suspension) => update({ suspension: suspension as Car['suspension'] })}
            />
          </details>
          <details>
            <summary>{t('Calculator · constant deceleration', '계산기 · 일정 감속 가정')}</summary>
            <Num name="m/s²" min={0.01} value={decel} on={D} />
            {num('reaction', 'Reaction s')}
            <Data
              row={{
                'Speed m/s': v,
                'Kinetic J': 0.5 * (c.mass + c.load) * v * v,
                'Radius m': a.radius,
                'Brake m': b.brake,
                'Reaction m': b.delay,
                'Stop m': b.total,
                'Friction brake m': stopping(v, 9.81 * friction(m, c), 0).brake,
                'Drag N': env.drag,
                'Roll N': env.roll,
                'Grade N': env.grade,
                'Power kW': ((env.drag + env.roll + env.grade) * v) / 1000,
              }}
            />
          </details>
          <details>
            <summary>{t('Components', '부품 조립')}</summary>
            <Choice
              name="View"
              options={vehicle.shape.display.removeDefault().options}
              value={c.display}
              on={(display) => update({ display: display as Car['display'] })}
            />
            <Choice name="Part" options={parts} value={k} on={K} />
            <button
              onClick={() =>
                update({ components: [...c.components, part(k as (typeof parts)[number], [0, 0.6, 0])] })
              }
            >
              + {k}
            </button>
            {c.components.map((x, i) => (
              <details key={i}>
                <summary>{x.type}</summary>
                <Vector
                  name="m"
                  value={x.position}
                  on={(position) =>
                    update({ components: c.components.map((b) => (x === b ? { ...b, position } : b)) })
                  }
                />
                <button onClick={() => update({ components: c.components.filter((b) => x !== b) })}>
                  −
                </button>
              </details>
            ))}
          </details>
        </>
      )}
      {['Electric Vehicle', 'Charging'].includes(tab) && (
        <>
          <Check name="EV" value={c.ev} on={(ev) => update({ ev })} />
          {num('capacity', 'kWh', 0.001)}
          {num('soc', 'SOC %', 0, 100)}
          {num('health', 'SOH 0–1', 0.01, 1)}
          {num('voltage', 'V', 0.01)}
          {num('discharge', 'Max out kW', 0.01)}
          {num('charge', 'Max in kW', 0.01)}
          {num('eff', 'Drive η', 0.01, 1)}
          {num('chargeEff', 'Charge η', 0.01, 1)}
          {num('regen', 'Recovery %', 0, 100)}
          {num('temperature', '°C', -100, 150)}
          {num('aux', 'Aux kW')}
          {num('ac', 'HVAC kW')}
          {num('goal', 'Target SOC %', 0, 100)}
          {num('consumption', 'Wh/km', 0.01)}
          <p>{s?.d.metrics['Brake N'] ? 'Wheels → Motor → Battery' : 'Battery → Motor → Wheels'}</p>
          <Data
            row={{
              'Initial kWh': energy,
              'Ideal range km': range(energy, c.consumption),
              'kWh/100km': c.consumption / 10,
              'km/kWh': 1000 / c.consumption,
              'Charge min ≈': minutes(
                (Math.max(0, c.goal - c.soc) * c.capacity * c.health) / 100,
                c.charge * c.chargeEff,
              ),
              'Recovered kWh': s?.d.recovered,
            }}
          />
        </>
      )}
      {tab === 'Autonomous' && (
        <>
          <p>{t('Rule-based lane guidance · virtual only', '규칙 기반 차선 유도 · 가상 전용')}</p>
          {num('following', 'Gap s')}
          {num('look', 'Lookahead m', 0.2)}
          {num('lane', 'Lane', 1, 8, 1)}
          <Check name="ACC" value={c.acc} on={(acc) => update({ acc })} />
          <Check name="AEB" value={c.aeb} on={(aeb) => update({ aeb })} />
          <p>{s?.route.map((x) => x.to.name).join(' → ')}</p>
          <Data row={{ 'Lateral m': s?.error, 'Travel m': s?.d.travel, 'Delay s': s?.delay }} />
        </>
      )}
      {tab === 'Sensor' && (
        <>
          <p>
            {t('Ground truth · ray distances and relative speed', '객체 기반 · 광선 거리 및 상대 속도')}
          </p>
          <Check name="LiDAR" value={c.lidar} on={(lidar) => update({ lidar })} />
          <Check name="Radar" value={c.radar} on={(radar) => update({ radar })} />
          <Check name="3D points" value={c.show} on={(show) => update({ show })} />
          <Vector name="Mount m" value={c.mount} on={(mount) => update({ mount })} />
          {num('range', 'Range m', 0.1)}
          {num('angle', '°', -360, 360)}
          {num('fov', 'FOV °', 0.1, 360)}
          {num('hz', 'Hz', 0.1, 60)}
          {num('noise', '±m')}
          <svg viewBox="-100 -100 200 200" style={{ background: '#0a1420' }}>
            {s?.rays.map((x, i) => (
              <line
                key={i}
                stroke="#58debf"
                y2={(-95 * x) / c.range}
                transform={'rotate(' + (0.5 - i / 60) * c.fov + ')'}
              />
            ))}
          </svg>
          {s?.seen.slice(0, 8).map((x, i) => (
            <p key={i}>
              {x.name} · {f(x.dist)}m · {f(x.relative)}m/s · {f(x.bearing)}°
            </p>
          ))}
        </>
      )}
      {['Fleet', 'Mobility', 'Logistics'].includes(tab) && (
        <>
          <Choice
            name="Service"
            options={services}
            value={c.service}
            on={(service) => update({ service: service as Car['service'] })}
          />
          {num('depart', 'Depart s')}
          {num('interval', 'Headway s')}
          {num('seats', 'Seats', 1, 10000, 1)}
          {num('payload', 'Payload kg')}
          {num('maintenance', 'Service at s · 0 off')}
          {num('priority')}
          <Check name="Available" value={c.available} on={(available) => update({ available })} />
          <Check name="Return" value={c.loop} on={(loop) => update({ loop })} />
          <Link name="+ Stop" items={nodes} value="" on={(id) => update({ stops: [...c.stops, id] })} />
          {c.stops.map((k, i) => (
            <button key={i} onClick={() => update({ stops: c.stops.filter((_, j) => j !== i) })}>
              − {nodes.find((x) => x.id === k)?.name}
            </button>
          ))}
          <button
            onClick={() => {
              const result = new Network(p.objects).order(c.origin, c.stops, m.cost)
              if (result) update({ stops: result })
              else alert(t('No path', '경로 없음'))
            }}
          >
            {t('Nearest + swap ≈', '최근접 + 교환 근사')}
          </button>
        </>
      )}
    </>
  )
}
function RoadPanel({ o }: { o: Item }) {
  const p = useEditor((s) => s.project),
    nodes = p.objects.filter(isNode),
    g = useMemo(() => new Network(p.objects), [p.objects]),
    t = useT(),
    e = active?.transport
  const [a, A] = useState(''),
    [b, B] = useState('')
  function fields() {
    if (isLink(o)) {
      const r = o.transit.road,
        patch = (x: Partial<typeof r>) => change(o, { transit: { road: { ...r, ...x } } }),
        num = numeric(r, patch),
        link = g.edges.find((x) => x.o === o)
      return (
        <>
          <Link name="From" items={nodes} value={r.from} on={(from) => patch({ from })} />
          <Link name="To" items={nodes} value={r.to} on={(to) => patch({ to })} />
          <p>{link ? f(link.length) + ' m' : r.closed ? 'Closed' : 'Invalid link'}</p>
          {num('curve', 'Bend m', -1000, 1000)}
          {num('lanes', 'Lanes', 1, 8, 1)}
          {num('laneWidth', 'Width m', 1, 10)}
          {num('limit', 'km/h', 0.1, 400)}
          {num('friction', 'μ scale', 0.01)}
          {num('capacity', 'veh/h', 0.01)}
          <Check name="One way" value={r.oneWay} on={(oneWay) => patch({ oneWay })} />
          <Check name="Closed" value={r.closed} on={(closed) => patch({ closed })} />
        </>
      )
    }
    if (isNode(o)) {
      const n = o.transit.node,
        patch = (x: Partial<typeof n>) => change(o, { transit: { node: { ...n, ...x } } }),
        num = numeric(n, patch)
      return (
        <>
          <Vector name="XYZ m" value={o.position} on={(position) => change(o, { position })} />
          <Check name={t('Signals', '교통신호')} value={n.signal} on={(signal) => patch({ signal })} />
          {n.signal && (
            <>
              <p>X / Z · {e?.lights.get(o.id)?.join(' / ')}</p>
              {num('green', 'Green s', 0.1)}
              {num('yellow', 'Yellow s', 0.1)}
              {num('clear', 'All red s', 0.1)}
              {num('phase', 'Offset s')}
              <Check name="Adaptive" value={n.adaptive} on={(adaptive) => patch({ adaptive })} />
              <label className="spread">
                PLC enable
                <input value={n.plc} onChange={(v) => patch({ plc: v.target.value })} />
              </label>
            </>
          )}
          {has(chargers, o.kind) && (
            <>
              <h3>{t('Charging', '충전')}</h3>
              {num('ports', 'Ports', 1, 10000, 1)}
              {num('power', 'kW / port', 0.1)}
              {num('eff', 'η', 0.01, 1)}
              {num('start', 'Open h', 0, 24)}
              {num('end', 'Close h', 0, 24)}
              <label className="spread">
                Connector
                <input value={n.connector} onChange={(e) => patch({ connector: e.target.value })} />
              </label>
              <Check name="Available" value={n.enabled} on={(enabled) => patch({ enabled })} />
            </>
          )}
          {num('demand', 'Trips / h')}
          <Link
            name="To"
            value={n.destination}
            items={nodes}
            on={(destination) => patch({ destination })}
          />
          <Choice
            name="Service"
            options={services}
            value={n.service}
            on={(service) => patch({ service: service as typeof n.service })}
          />
          {o.kind === 'Parking Area' && (
            <>
              <Choice
                name="Parking"
                options={station.shape.parking.removeDefault().options}
                value={n.parking}
                on={(parking) => patch({ parking: parking as typeof n.parking })}
              />
              {num('length', 'Length m', 0.1)}
              {num('width', 'Width m', 0.1)}
            </>
          )}
        </>
      )
    }
  }
  return (
    <>
      <h3>
        {o.name} · {o.id.slice(0, 4)}
      </h3>
      {fields()}
      <h3>{t('Connect nodes', '노드 연결')}</h3>
      <Link name="A" items={nodes} value={a} on={A} />
      <Link name="B" items={nodes} value={b} on={B} />
      <button
        disabled={!a || !b || a === b}
        onClick={() => {
          const x = road(g.nodes.get(a)!, g.nodes.get(b)!)
          edit({ objects: [...p.objects, x] }, [x.id])
        }}
      >
        + Road
      </button>
      {a && b && (
        <p>
          {Number.isFinite(g.length(a, b, p.mobility.cost))
            ? f(g.length(a, b, p.mobility.cost)) + (p.mobility.cost === 'Time' ? ' s' : ' m')
            : t('No path', '경로 없음')}
        </p>
      )}
      {g.errors.map((k, i) => (
        <p key={i}>⚠ {k}</p>
      ))}
    </>
  )
}
function Requests({ logistics }: { logistics: boolean }) {
  const p = useEditor((s) => s.project),
    m = p.mobility,
    t = useT(),
    nodes = p.objects.filter(isNode),
    e = active?.transport
  const [v, V] = useState<Trip>(() =>
      request.parse({ id: id(), service: logistics ? 'Delivery' : 'Taxi' }),
    ),
    patch = (x: Partial<Trip>) => V({ ...v, ...x }),
    num = numeric(v, patch)
  return (
    <>
      <h3>{t('Transport orders', '운송 요청')}</h3>
      <Choice
        name="Dispatch"
        value={m.policy}
        options={policy}
        on={(policy) => config({ policy: policy as Mobility['policy'] })}
      />
      <Choice
        name="Service"
        value={v.service}
        options={services.slice(1)}
        on={(service) => patch({ service: service as Trip['service'] })}
      />
      <Link name="From" value={v.origin} items={nodes} on={(origin) => patch({ origin })} />
      <Link name="To" value={v.destination} items={nodes} on={(destination) => patch({ destination })} />
      <Link
        name="Vehicle"
        items={p.objects.filter(isCar)}
        value={v.assigned}
        on={(assigned) => patch({ assigned })}
      />
      <Link name="Transfer" items={nodes} value={v.transfer} on={(transfer) => patch({ transfer })} />
      {logistics && (
        <Link
          name="Source"
          items={p.objects.filter((a) => a.robot || a.equipment.feed)}
          value={v.source}
          on={(source) => patch({ source })}
        />
      )}
      {num('people', 'Pax', 1, 1000, 1)}
      {num('kg', 'kg')}
      {num('time', 'Start s')}
      {num('deadline', 'Deadline s')}
      <button
        disabled={!v.origin || !v.destination || v.destination === v.origin}
        onClick={() => {
          const next = { ...v, id: id() }
          config({ requests: [...m.requests, next] })
          if (e?.last) e.enqueue(next)
        }}
      >
        + {t('Request', '호출')}
      </button>
      {m.requests.map((x, i) => (
        <div key={x.id}>
          {i + 1} {x.service} · {e?.jobs.find((j) => j.id === x.id)?.status ?? '—'}
          <button
            onClick={() => {
              e?.cancel(x.id)
              config({ requests: m.requests.filter((a) => a !== x) })
            }}
          >
            −
          </button>
        </div>
      ))}
    </>
  )
}
function Business() {
  const b = useEditor((s) => s.project.mobility.business),
    num = numeric(b, (x) => config({ business: { ...b, ...x } })),
    [factor, F] = useState(1),
    t = useT()
  return (
    <details>
      <summary>{t('Business scenarios · KRW', '사업 시나리오 · 원')}</summary>
      <p>
        {t(
          'Per vehicle per day · tax, depreciation and finance excluded',
          '차량당 일 기준 · 세금, 감가상각, 금융비용 제외',
        )}
      </p>
      {(Object.keys(b) as (keyof typeof b)[]).map((k) =>
        num(
          k,
          k,
          k === 'vehicles' ? 1 : ['km', 'hours', 'minutes', 'wh'].includes(k) ? 0.01 : 0,
          k === 'empty'
            ? 99
            : k === 'hours'
              ? 24
              : k === 'vehicles'
                ? 10000
                : ['purchase', 'infrastructure'].includes(k)
                  ? 1e12
                  : 1e7,
          k === 'vehicles' ? 1 : 0.1,
        ),
      )}
      {[0.7, 1, 1.3].map((v) => (
        <button className={v === factor ? 'active' : ''} key={v} onClick={() => F(v)}>
          × {v}
        </button>
      ))}
      <Data row={business(b, factor)} />
    </details>
  )
}
const labs = [
  'Acceleration',
  'Braking',
  'Steering',
  'Suspension',
  'Range',
  'Regeneration',
  'Signal control',
  'Lane following',
  'LiDAR',
  'Dispatch',
  'Charging',
  'Rural access',
  'Logistics',
  'Smart city',
  'Business',
]
export function TransportPanel({ tab }: { tab: string }) {
  const { project: p } = useEditor(),
    o = useSelected() ?? p.objects.find((x) => x.transit),
    m = p.mobility,
    num = numeric(m, config),
    t = useT(),
    data = live((s) => s.data),
    e = active?.transport
  const cars = p.objects.filter(isCar)
  return (
    <>
      <small>
        {t(
          'Virtual only · bicycle + lane model · example costs',
          '가상 전용 · 자전거·차선 모델 · 예시 단가',
        )}
      </small>
      {tab === 'Analysis' ? (
        <>
          <button
            onClick={() => download('transport.json', JSON.stringify({ samples: data, jobs: e?.jobs }))}
          >
            JSON
          </button>
          <Analysis />
        </>
      ) : tab === 'Experiment' ? (
        <>
          {labs.map((x, i) => (
            <details key={x}>
              <summary>
                {i + 1} · {x}
              </summary>
              <p>
                {
                  [
                    'F = ma',
                    'v² / 2a',
                    'L / tan δ',
                    'mẍ + cẋ + kx',
                    'kWh ÷ Wh/km × 1000',
                    'η ∫ F v dt',
                    'Green / cycle',
                    'Δ lateral m',
                    'Ray → hit m',
                    'Pickup − request',
                    'E / P',
                    'Trips / h',
                    'Nearest + swap',
                    'Σ vehicles / road km',
                    'Revenue − cost',
                  ][i]
                }
              </p>
              <p>
                {t('Change input and compare', '입력 변경 후 비교')} ·{' '}
                {
                  [
                    'kg → m/s²',
                    'μ → m',
                    '° → m',
                    'Bump → mm',
                    'SOC → km',
                    'Regen → kWh',
                    'Green → delay',
                    'Lookahead → Δ',
                    'FOV → hits',
                    'Fleet → wait',
                    'Ports → queue',
                    'Demand → wait',
                    'kg → trips',
                    'Cars → km/h',
                    'Fare → profit',
                  ][i]
                }
              </p>
              <button
                onClick={() => {
                  load([0, 2, 0, 0, 1, 2, 4, 6, 7, 9, 10, 11, 13, 14, 16][i])
                  if (i === 3) config({ bump: 0.04 })
                }}
              >
                {t('Reset experiment', '실험 초기화')}
              </button>
            </details>
          ))}
          <Analysis />
        </>
      ) : (
        <>
          {tab === 'Traffic' && (
            <>
              <Choice
                name="Model"
                options={mobility.shape.model.removeDefault().options}
                value={m.model}
                on={(model) => {
                  set({ run: 'ready' })
                  config({ model: model as Mobility['model'] })
                }}
              />
              <Choice
                name="Route"
                options={['Time', 'Distance']}
                value={m.cost}
                on={(cost) => config({ cost: cost as Mobility['cost'] })}
              />
              {num('hour', 'Hour', 0, 24)}
              {num('peak', 'Peak ×', 0.01)}
              <button
                onClick={() => {
                  const a = p.objects.filter(isNode)
                  if (a.length < 2) return alert('2 nodes')
                  const v = car('Sedan', a[0].position, {
                    origin: a[0].id,
                    destination: a.at(-1)!.id,
                    depart: cars.length * 3,
                  })
                  edit({ objects: [...p.objects, v] }, [v.id])
                }}
              >
                + {t('Traffic vehicle', '교통 차량')}
              </button>
              <Data row={e?.sample('') ?? {}} />
            </>
          )}
          {tab === 'Charging' && (
            <>
              {num('grid', 'Grid kW')}
              {num('nightPrice', 'Night ₩/kWh')}
              <Check name="Smart" value={m.smart} on={(smart) => config({ smart })} />
              <p>{f(e?.grid ?? 0)} kW</p>
            </>
          )}
          {['Vehicle', 'Traffic'].includes(tab) && (
            <details>
              <summary>{t('Weather / road', '기상 / 노면')}</summary>
              <Choice
                name="Weather"
                options={mobility.shape.weather.removeDefault().options}
                value={m.weather}
                on={(weather) => config({ weather: weather as Mobility['weather'] })}
              />
              <Check name="Night" value={m.night} on={(night) => config({ night })} />
              {num('ambient', '°C', -80, 100)}
              {num('wind', 'm/s', -100, 100)}
              {num('visibility', 'Sight m', 0.1)}
              {num('friction', 'μ ×', 0.01)}
              {num('slope', 'Manual °', -60, 60)}
              {num('bump', 'Bump m', 0, 1)}
            </details>
          )}
          {['Mobility', 'Logistics'].includes(tab) && (
            <>
              <Business />
              <Requests key={tab} logistics={tab === 'Logistics'} />
            </>
          )}
          {['Mobility', 'Fleet', 'Charging', 'Logistics'].includes(tab) && (
            <>
              <h3>
                {t('Fleet', '차량 관제')} · {cars.length}
              </h3>
              {cars.map((a) => {
                const s = e?.states.get(a.id)
                return (
                  <button key={a.id} onClick={() => select(a.id)}>
                    {a.name} {a.id.slice(0, 4)} · {s?.fault || s?.phase || '—'}
                    {s && (
                      <>
                        <br />
                        {f(s.d.v * 3.6)} km/h · {f(s.d.travel)}m · {occupants(s)} pax · {cargo(s)}kg{' '}
                        {s.c.ev && f(soc(s)) + '%'}
                      </>
                    )}
                  </button>
                )
              })}
            </>
          )}
          {o && isCar(o) ? (
            <VehiclePanel o={o} c={o.transit.car} tab={tab} />
          ) : o ? (
            <RoadPanel o={o} />
          ) : (
            <p>{t('Select a preset or place objects.', '예제를 선택하거나 객체를 추가하세요.')}</p>
          )}
        </>
      )}
    </>
  )
}
