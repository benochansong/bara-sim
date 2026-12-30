import { Box3, Vector3 as Vec } from 'three'
import type { Item, Project } from '../../core/project/model'
import type { Runtime } from '../../core/simulation/Runtime'
import { hazards, guards, workers, has, type Safety } from './catalog'
import { route } from '../robotics/navigation'
export type Prop = Item & { safety: Safety }
export const props = (p: Project) => p.objects.filter((a): a is Prop => !!a.safety)
export const score = (l: number, s: number, size = 5) => Math.min(size, l) * Math.min(size, s)
export function leq(levels: { db: number; hours: number }[]) {
  const duration = levels.reduce((s, a) => s + a.hours, 0)
  return duration
    ? 10 * Math.log10(levels.reduce((s, a) => s + a.hours * 10 ** (a.db / 10), 0) / duration)
    : undefined
}
export function assess(p: Project) {
  const all = props(p),
    risks = all.filter((a) => has(hazards, a.kind)),
    staff = all.filter((a) => has(workers, a.kind)),
    t = p.training
  const before = risks.reduce((s, { safety: a }) => s + score(a.likelihood, a.severity, t.matrix), 0),
    after = risks.reduce((s, { safety: a }) => s + score(a.after, a.residual, t.matrix), 0)
  return {
    Hazards: risks.length,
    Found: risks.filter((a) => a.safety.found).length,
    Missed: risks.filter((a) => !a.safety.found).length,
    Actions: risks.filter((a) => a.safety.action).length,
    Pending: risks.filter((a) => !a.safety.verified).length,
    Controls: all.filter((a) => !has(hazards, a.kind) && !has(workers, a.kind) && a.safety.installed)
      .length,
    'Initial score': before,
    'Residual score': after,
    'Zones visited': t.visited.length,
    Answers: t.attempts.length,
    ...(staff.length
      ? {
          'PPE %':
            (100 * staff.filter((a) => t.required.every((x) => a.safety.ppe.includes(x))).length) /
            staff.length,
        }
      : {}),
    ...(t.attempts.length
      ? {
          'Accuracy %': (100 * t.attempts.filter((a) => a.ok).length) / t.attempts.length,
          'Response s': t.attempts.reduce((s, a) => s + a.seconds, 0) / t.attempts.length,
        }
      : {}),
  }
}
function agent(a: Prop) {
  return {
    pos: new Vec(...a.position),
    dir: new Vec(1, 0, 0),
    path: a.safety.route.map((v) => new Vec(...v)),
    status: 'Idle',
    arrival: 0,
    alarm: false,
    blocked: false,
  }
}
export function evacuation(start: Vec, items: Prop[], walls: Item[]) {
  const goals = items.filter((a) => a.kind === 'Emergency Exit' && a.safety.installed && !a.safety.open),
    end = items.find((a) => a.kind === 'Assembly Point' && a.safety.installed)
  const blocks = walls
    .filter((a) =>
      ['Blocked Route', 'Exterior Wall', 'Interior Wall', 'Partition', 'Barricade', 'Obstacle'].includes(
        a.kind,
      ),
    )
    .map((a) =>
      new Box3().setFromCenterAndSize(
        new Vec(a.position[0], start.y, a.position[2]),
        new Vec(...a.scale),
      ),
    )
  if (!end || !goals.length) throw Error('Exit / assembly')
  const to = (a: Item) => new Vec(a.position[0], start.y, a.position[2])
  for (const exit of goals
    .sort((a, b) => start.distanceTo(to(a)) - start.distanceTo(to(b)))
    .slice(0, 5)) {
    try {
      return [...route(start, to(exit), blocks), ...route(to(exit), to(end), blocks)]
    } catch {
      continue
    }
  }
  throw Error('Blocked')
}
export function guarded(a: Prop, all: Prop[]) {
  const allowed =
    a.kind === 'Falling'
      ? ['Safety Railing', 'Opening Cover']
      : a.kind === 'Falling Object'
        ? ['Barricade', 'Toe Board']
        : a.kind === 'Electrical Hazard'
          ? ['Insulating Barrier']
          : has(
                [
                  'Entanglement',
                  'Crushing',
                  'Pinch Point',
                  'Shearing',
                  'Cutting',
                  'In-running nip',
                  'Tangential nip',
                  'Restricted Area',
                ],
                a.kind,
              )
            ? guards.slice(0, 6)
            : []
  return all.some(
    (x) =>
      x.safety.target === a.id &&
      has(allowed, x.kind) &&
      x.safety.installed &&
      !x.safety.open &&
      new Vec(...x.position).distanceTo(new Vec(...a.position)) <= a.safety.radius,
  )
}
export class SafetyEngine {
  workers = new Map<string, ReturnType<typeof agent>>()
  latched = false
  elapsed = 0
  alarmTime = 0
  reason = ''
  events: string[] = []
  contacts = new Set<string>()
  positions = new Map<string, Vec>()
  loads = new Map<string, ReturnType<typeof agent>>()
  previous?: Item[]
  alarm = false
  step(p: Project, dt: number, rt?: Runtime) {
    const all = props(p),
      t = p.training
    if (!all.length && !t.emergency && t.loto === 0) return
    this.elapsed += dt
    const danger = all.filter((a) => has(hazards, a.kind)),
      staff = all.filter((a) => has(workers, a.kind)),
      devices = all.filter((a) => a.safety.installed)
    const alarm =
      t.alarm ||
      devices.some(
        (a) =>
          ['Manual Alarm Button', 'Fire Alarm', 'Smoke Detector', 'Heat Detector'].includes(a.kind) &&
          a.safety.open,
      )
    if (alarm && !this.alarm) this.alarmTime = this.elapsed
    this.alarm = alarm
    const stop = (reason: string) => {
      if (!this.latched) {
        this.reason = reason
        this.events.unshift(this.elapsed.toFixed(2) + ' s · ' + reason)
      }
      this.latched = true
    }
    if (t.emergency || devices.some((x) => x.kind === 'Emergency Stop Button' && x.safety.open))
      stop('E-STOP')
    if (devices.some((x) => x.kind === 'Interlocked Guard' && x.safety.open)) stop('Interlock')
    if (t.loto >= 2 && t.loto < 7) stop('LOTO')
    if (devices.some((a) => a.kind === 'Training Load' && a.safety.weight > a.safety.capacity))
      stop('Overload')
    this.contacts.clear()
    if (this.previous !== p.objects) {
      for (const id of this.workers.keys()) if (!staff.some((o) => o.id === id)) this.workers.delete(id)
      for (const id of this.loads.keys()) if (!all.some((o) => o.id === id)) this.loads.delete(id)
    }
    for (const item of devices.filter((a) => a.kind === 'Training Load' || a.kind === 'Forklift')) {
      const s = this.loads.get(item.id) ?? agent(item)
      this.loads.set(item.id, s)
      const next = s.path[0]
      if (next && !this.latched) {
        s.pos.addScaledVector(
          next.clone().sub(s.pos).normalize(),
          Math.min(s.pos.distanceTo(next), dt * item.safety.speed),
        )
        if (s.pos.distanceTo(next) < 0.001) s.path.shift()
      }
    }
    for (const a of danger) {
      const target = a.safety.target,
        body = rt?.physics?.bodies.get(target)
      const pos =
        this.loads.get(target)?.pos ??
        rt?.transport?.states.get(target)?.pos ??
        rt?.robot.states.get(target)?.pos ??
        (body ? new Vec().copy(body.translation()) : new Vec(...a.position))
      this.positions.set(a.id, pos.clone())
    }
    for (const o of staff) {
      let w = this.workers.get(o.id)
      const prev = this.previous?.find((x) => x.id === o.id)
      if (!w || (!alarm && (prev?.position !== o.position || prev?.safety?.route !== o.safety.route))) {
        w = agent(o)
        this.workers.set(o.id, w)
      }
      if (alarm && (!w.alarm || this.previous !== p.objects) && !w.arrival) {
        w.alarm = true
        try {
          w.path = evacuation(w.pos, all, p.objects)
          w.blocked = false
        } catch {
          w.path = []
          w.blocked = true
        }
      }
      if (!alarm && w.alarm) {
        w.alarm = false
        w.path = []
        w.blocked = false
        w.arrival = 0
      }
      const before = w.pos.clone(),
        next = w.path[0],
        moving = next && (alarm || (o.safety.task === 'Walking' && !this.latched))
      if (moving) {
        const d = next.clone().sub(w.pos),
          l = d.length()
        if (l) w.dir.copy(d).normalize()
        w.pos.addScaledVector(w.dir, Math.min(l, o.safety.speed * dt))
        if (w.pos.distanceTo(next) < 0.001) w.path.shift()
        if (alarm && !w.path.length) w.arrival = this.elapsed - this.alarmTime
      }
      w.status = alarm
        ? w.blocked
          ? 'Blocked'
          : w.arrival
            ? 'Assembled'
            : 'Evacuating'
        : this.latched
          ? 'Stopped'
          : moving
            ? 'Walking'
            : o.safety.task === 'Walking'
              ? 'Idle'
              : o.safety.task
      for (const a of danger) {
        const pos = this.positions.get(a.id)!
        if (
          w.pos.clone().setY(pos.y).distanceTo(pos) > a.safety.radius ||
          Math.abs(w.pos.y - pos.y) > 2.5
        )
          continue
        if (!alarm && guarded(a, all)) {
          w.pos.copy(before)
          w.status = 'Barrier'
          continue
        }
        this.contacts.add(a.id)
        const sensed = devices.some(
          (d) =>
            ['Light Curtain', 'Area Scanner', 'Presence Sensor'].includes(d.kind) &&
            d.safety.target === a.id,
        )
        if (
          sensed ||
          (!guarded(a, all) &&
            [
              'Entanglement',
              'Crushing',
              'Pinch Point',
              'Shearing',
              'Cutting',
              'Falling',
              'Falling Object',
              'Vehicle Collision',
              'Restricted Area',
              'In-running nip',
              'Tangential nip',
            ].includes(a.kind))
        )
          stop(a.name + ' · ' + o.name)
      }
    }
    this.previous = p.objects
  }
  render(p: Project, nodes: Runtime['nodes']) {
    for (const a of props(p)) {
      const n = nodes.get(a.id)
      if (!n) continue
      const w = this.workers.get(a.id)
      const pos = this.positions.get(a.id) ?? this.loads.get(a.id)?.pos
      if (pos) n.position.copy(pos)
      if (w) {
        n.position.copy(w.pos)
        n.rotation.y = Math.atan2(w.dir.x, w.dir.z)
        const trail = n.getObjectByName('walkPath')
        if (trail) {
          trail.visible = !this.alarm
          trail.rotation.y = -n.rotation.y
          trail.position
            .set(...a.position)
            .sub(n.position)
            .applyAxisAngle(new Vec(0, 1, 0), -n.rotation.y)
        }
        for (const side of [-1, 1]) {
          const leg = n.getObjectByName('leg' + side)
          if (leg)
            leg.rotation.x =
              (a.safety.pose === 'Sitting' ? -1 : 0) +
              (['Walking', 'Evacuating'].includes(w.status)
                ? side * Math.sin(this.elapsed * 8) * 0.38
                : 0)
        }
      }
      const ring = n.getObjectByName('risk')
      if (ring) ring.scale.setScalar(this.contacts.has(a.id) ? 1.15 : 1)
      const beacon = n.getObjectByName('beacon')
      if (beacon) beacon.visible = this.alarm
    }
  }
  sample(p: Project) {
    if (!p.objects.some((x) => x.safety)) return {}
    const agents = [...this.workers.values()]
    return {
      ...assess(p),
      Contacts: this.contacts.size,
      Interlock: +this.latched,
      Evacuated: agents.filter((x) => x.arrival > 0).length,
      'Evacuation s': Math.max(0, ...agents.map((x) => x.arrival)),
    }
  }
}
