import { Vector3 as Vec } from 'three'
import { chargers, has, type Car, type Mobility, type Trip } from './catalog'
import { initial, rad, charge } from './dynamics'
import { Network, type Edge, point } from './network'
import type { Item } from '../../core/project/model'
export type Vehicle = Item & { transit: { car: Car } }
export const isCar = (o: Item): o is Vehicle => !!o.transit?.car
export function driver(o: Vehicle) {
  const c = o.transit.car
  return {
    o,
    c,
    d: initial(c),
    pos: new Vec(...o.position),
    yaw: -o.rotation[1] * rad,
    current: c.origin,
    dest: '',
    route: [] as Edge[],
    progress: 0,
    phase: 'Idle',
    fault: '',
    warning: '',
    assigned: undefined as Job | undefined,
    aboard: [] as Job[],
    trips: 0,
    fare: 0,
    empty: 0,
    paid: 0,
    started: false,
    arrival: 0,
    elapsed: 0,
    wait: 0,
    delay: 0,
    until: c.depart,
    busIndex: 0,
    charged: 0,
    charging: 0,
    cost: 0,
    joined: 0,
    station: '',
    sensor: 0,
    rays: [] as number[],
    seen: [] as { name: string; dist: number; relative: number; bearing: number }[],
    error: 0,
    trace: [] as Vec[],
    next: 0,
    emergency: false,
  }
}
export type Driver = ReturnType<typeof driver>
export type Job = Trip & {
  status: string
  car: string
  pickup: number
  finish: number
  startKm: number
  fare: number
}
export const job = (a: Trip): Job => ({
  ...a,
  status: 'Waiting',
  car: '',
  pickup: 0,
  finish: 0,
  startKm: 0,
  fare: 0,
})
export const soc = (s: Driver) => (100 * s.d.energy) / (s.c.capacity * s.c.health)
export function fail(s: Driver, why: string) {
  s.fault = why
  s.phase = 'Fault'
  s.d.v = 0
  if (s.assigned) s.assigned.status = 'Failed'
  for (const j of s.aboard) j.status = 'Failed'
}
export function plan(s: Driver, end: string, graph: Network, m: Mobility, phase: string) {
  const path = graph.route(s.current, end, m.cost)
  if (!path) {
    fail(s, 'No route')
    return
  }
  s.route = path.slice()
  s.dest = end
  s.progress = 0
  s.phase = phase
  if (path.length) {
    const e = path[0],
      t = e.curve.getTangentAt(0)
    s.pos.copy(point(e, 0, s.c.lane))
    s.yaw = Math.atan2(t.z, t.x)
  } else s.pos.fromArray(graph.nodes.get(end)!.position)
}
export const occupants = (s: Driver) =>
  s.aboard.reduce((a, j) => a + (j.service === 'Delivery' ? 0 : j.people), 0)
export const cargo = (s: Driver) => s.aboard.reduce((a, j) => a + j.kg, 0)
export function dispatch(list: Driver[], jobs: Job[], g: Network, m: Mobility, now: number) {
  const pending = jobs.filter((x) => x.status === 'Waiting' && x.time <= now && x.service !== 'Bus')
  if (m.policy === 'Demand') {
    const demand = new Map<string, number>()
    for (const a of pending) demand.set(a.origin, (demand.get(a.origin) ?? 0) + a.people)
    pending.sort((a, b) => demand.get(b.origin)! - demand.get(a.origin)!)
  }
  for (const j of pending.slice(0, 100)) {
    const leg = g.length(j.origin, j.destination, 'Distance')
    if (!Number.isFinite(leg)) {
      j.status = 'Unreachable'
      continue
    }
    let pick: Driver | undefined,
      best = Infinity
    for (const s of list) {
      const c = s.c
      if (
        s.phase !== 'Idle' ||
        s.assigned ||
        s.aboard.length ||
        c.mode !== 'Service' ||
        !c.available ||
        s.until > now ||
        c.service !== j.service ||
        (j.assigned && j.assigned !== s.o.id) ||
        j.people > c.seats ||
        j.kg + c.load > c.payload
      )
        continue
      const distance = g.length(s.current, j.origin, 'Distance')
      if (c.ev && (soc(s) < 10 || s.d.energy < ((distance + leg) * c.consumption) / 1e6)) continue
      const value =
        m.policy === 'Nearest'
          ? distance
          : g.length(s.current, j.origin, 'Time') + (m.policy === 'Battery' && c.ev ? 100 - soc(s) : 0)
      if (value < best) {
        best = value
        pick = s
      }
    }
    if (pick) {
      j.status = 'Assigned'
      j.car = pick.o.id
      pick.assigned = j
      plan(pick, j.origin, g, m, 'Pickup')
    }
  }
}
export function depot(s: Driver, g: Network, m: Mobility) {
  const choices = [...g.nodes.values()].filter(
    (a) =>
      has(chargers, a.kind) &&
      a.transit.node.enabled &&
      Number.isFinite(g.length(s.current, a.id, m.cost)),
  )
  choices.sort((a, b) => g.length(s.current, a.id, m.cost) - g.length(s.current, b.id, m.cost))
  const k = s.c.mode === 'Charge' && s.c.destination ? s.c.destination : choices[0]?.id
  if (!k || !choices.some((a) => a.id === k) || !s.c.ev) return fail(s, 'No charger')
  plan(s, k, g, m, 'To charger')
}
export function arrive(s: Driver, g: Network, m: Mobility, jobs: Job[], now: number) {
  const finish = (j: Job) => {
    j.status = 'Done'
    j.finish = now
    j.fare = m.business.base + ((s.d.travel - j.startKm) * m.business.perKm) / 1000
    s.trips++
    s.fare += j.fare
  }
  const board = (j: Job) => {
    j.pickup = now
    j.startKm = s.d.travel
    j.status = 'Onboard'
    j.car = s.o.id
    s.aboard.push(j)
  }
  s.d.v = 0
  s.arrival = now
  switch (s.phase) {
    case 'Pickup': {
      const j = s.assigned!
      board(j)
      s.until = now + 1
      plan(s, j.destination, g, m, 'Onboard')
      break
    }
    case 'Onboard':
      finish(s.assigned!)
      s.assigned = undefined
      s.aboard = []
      s.phase = 'Idle'
      s.until = now + 1
      if (s.c.service === 'Delivery' && s.c.loop) plan(s, s.c.origin, g, m, 'Return')
      break
    case 'Bus': {
      s.aboard = s.aboard.filter((j) => {
        if (j.destination !== s.current) return true
        finish(j)
        return false
      })
      const line = [s.c.origin, ...s.c.stops, s.c.destination].filter(Boolean)
      for (const j of jobs)
        if (
          j.status === 'Waiting' &&
          j.service === 'Bus' &&
          j.time <= now &&
          j.origin === s.current &&
          line.includes(j.destination) &&
          j.people + occupants(s) <= s.c.seats
        )
          board(j)
      s.busIndex = (s.busIndex + 1) % line.length
      s.until = now + (s.busIndex === 1 ? s.c.interval : 2)
      if (!s.busIndex && !s.c.loop) {
        s.phase = 'Arrived'
        break
      }
      plan(s, line[s.busIndex], g, m, 'Bus')
      break
    }
    case 'To charger':
      s.phase = 'Queued'
      s.station = s.current
      s.joined = now
      break
    case 'Return':
      s.phase = 'Idle'
      break
    case 'Parking': {
      const n = g.nodes.get(s.current)!
      if (
        n.kind !== 'Parking Area' ||
        n.transit.node.length < s.c.length ||
        n.transit.node.width < s.c.width
      )
        return fail(s, 'Parking size')
      s.phase = 'Parked'
      break
    }
    default:
      if (s.c.loop && s.c.origin !== s.c.destination)
        plan(s, s.current === s.c.origin ? s.c.destination : s.c.origin, g, m, 'Driving')
      else s.phase = 'Arrived'
  }
}
export function supply(
  list: Driver[],
  g: Network,
  m: Mobility,
  time: number,
  dt: number,
  adjustments: ((cut: number) => void)[] = [],
) {
  const hour = (m.hour + time / 3600) % 24,
    off = hour < 6 || hour >= 22
  let remaining = m.grid
  const queue = list
    .filter((s) => s.phase === 'Queued' || s.phase === 'Charging')
    .sort(
      (a, b) =>
        Number(b.phase === 'Charging') - Number(a.phase === 'Charging') ||
        b.c.priority - a.c.priority ||
        (m.smart ? soc(a) - soc(b) : a.joined - b.joined),
    )
  const ports = new Map<string, number>()
  for (const s of queue) {
    const a = g.nodes.get(s.station)?.transit.node
    if (!a) {
      fail(s, 'Missing charger')
      continue
    }
    const count = ports.get(s.station) ?? 0
    if (
      count >= a.ports ||
      !a.enabled ||
      !(a.start <= a.end ? hour >= a.start && hour < a.end : hour >= a.start || hour < a.end) ||
      remaining <= 0
    ) {
      s.phase = 'Queued'
      s.wait += dt
      continue
    }
    ports.set(s.station, count + 1)
    s.phase = 'Charging'
    s.charging += dt
    const input = Math.min(remaining, a.power, s.c.charge / a.eff),
      energy = charge(s.c, s.d, input, a.eff, dt)
    remaining = Math.max(0, remaining - (energy * 3600) / dt)
    s.charged += energy
    s.cost += energy * (off ? m.nightPrice : m.business.price)
    const station = s.station
    adjustments.push((cut) => {
      if (cut <= 0) return
      s.d.energy -= energy * a.eff * s.c.chargeEff * cut
      s.charged -= energy * cut
      s.cost -= energy * (off ? m.nightPrice : m.business.price) * cut
      s.station = station
      s.phase = 'Charging'
    })
    if (soc(s) >= s.c.goal - 1e-7) {
      s.station = ''
      s.phase = s.c.mode === 'Service' ? 'Idle' : 'Charged'
    }
  }
  return m.grid - remaining
}
