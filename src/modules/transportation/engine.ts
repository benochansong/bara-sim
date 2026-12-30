import { Box3, Vector3 as Vec, type Object3D } from 'three'
import type { Runtime } from '../../core/simulation/Runtime'
import type { Project, Item } from '../../core/project/model'
import { scan } from '../../core/simulation/range'
import { has, extras, request, type Mobility } from './catalog'
import { clamp, dynamics, friction, mps, rad } from './dynamics'
import { Network, point, signal } from './network'
import {
  driver,
  job,
  isCar,
  fail,
  plan,
  arrive,
  dispatch,
  depot,
  supply,
  soc,
  occupants,
  cargo,
  type Driver,
  type Job,
} from './fleet'
import { animate, resetPose } from './view'
export const keys = new Set<string>()
export const emptyRate = (empty: number, total: number) => (total > 0 ? (100 * empty) / total : 0)
type Target = { id: string; name: string; pos: Vec; box: Box3; velocity: Vec; driver?: Driver }
const forward = (yaw: number) => new Vec(Math.cos(yaw), 0, Math.sin(yaw))
function target(s: Driver): Target {
  const u = Math.abs(Math.cos(s.yaw)),
    v = Math.abs(Math.sin(s.yaw)),
    c = s.c
  return {
    id: s.o.id,
    name: s.o.name,
    pos: s.pos.clone(),
    box: new Box3().setFromCenterAndSize(
      s.pos.clone().add(new Vec(0, c.height / 2, 0)),
      new Vec(c.length * u + c.width * v, c.height, c.width * u + c.length * v),
    ),
    velocity: forward(s.yaw).multiplyScalar(s.d.v),
    driver: s,
  }
}
function sense(s: Driver, near: Target[], env: Mobility) {
  const c = s.c,
    yaw = s.yaw + c.angle * rad,
    range = Math.min(c.range, env.visibility) * (env.night ? 0.75 : 1),
    origin = new Vec(...c.mount).applyAxisAngle(new Vec(0, 1, 0), -s.yaw).add(s.pos)
  s.rays = c.lidar
    ? scan(
        origin,
        -yaw,
        c.fov * rad,
        range,
        c.noise,
        near.map((x) => x.box),
        61,
      )
    : []
  s.seen = []
  if (c.radar)
    for (const x of near) {
      const d = x.pos.clone().sub(origin),
        a = Math.atan2(d.z, d.x) - yaw,
        bearing = Math.atan2(Math.sin(a), Math.cos(a)) / rad
      if (Math.abs(bearing) > c.fov / 2 || d.length() > range) continue
      s.seen.push({
        name: x.name,
        dist: d.length(),
        relative: x.velocity.clone().addScaledVector(forward(s.yaw), -s.d.v).dot(d.normalize()),
        bearing,
      })
    }
  s.seen.sort((a, b) => a.dist - b.dist)
}
export class TransportEngine {
  graph = new Network([])
  last?: Item[]
  states = new Map<string, Driver>()
  jobs: Job[] = []
  time = 0
  adjustments: ((cut: number) => void)[] = []
  grid = 0
  next = 0
  volume = 0
  aggregate = 0
  lights = new Map<string, string[]>()
  counts = new Map<string, number>()
  queues = new Map<string, number>()
  generation = new Map<string, number>()
  extension = new Map<string, number>()
  reserved = new Map<string, string>()
  resetPose = resetPose
  init(p: Project) {
    this.last = p.objects
    this.graph = new Network(p.objects)
    this.states.clear()
    this.jobs = p.mobility.requests.map(job)
    for (const o of p.objects.filter(isCar)) this.states.set(o.id, driver(o))
  }
  enqueue(j: Mobility['requests'][number]) {
    if (!this.jobs.some((x) => x.id === j.id)) this.jobs.push(job(j))
  }
  cancel(id: string) {
    const j = this.jobs.find((a) => a.id === id)
    if (!j || !['Assigned', 'Waiting'].includes(j.status)) return
    const s = this.states.get(j.car)
    if (s?.assigned === j) {
      s.assigned = undefined
      s.phase = 'Return'
    }
    j.status = 'Cancelled'
  }
  refresh(p: Project, rt?: Runtime) {
    const g = this.graph,
      m = p.mobility
    if (g.cache.size) g.cache.clear()
    for (const o of g.nodes.values()) {
      const a = o.transit.node
      if (!a.demand || !a.destination) continue
      const hour = (m.hour + this.time / 3600) % 24,
        rate = a.demand * ((hour >= 7 && hour < 10) || (hour >= 17 && hour < 20) ? m.peak : 1)
      const due = this.generation.get(o.id) ?? 0
      if (this.time >= due && this.jobs.length < 3000) {
        this.jobs.push(
          job(
            request.parse({
              id: crypto.randomUUID(),
              origin: o.id,
              destination: a.destination,
              time: this.time,
              service: a.service,
            }),
          ),
        )
        this.generation.set(o.id, this.time + 3600 / rate)
      }
    }
    for (const j of this.jobs)
      if (j.source && j.status === 'Waiting') {
        const ready = rt?.robot.states.get(j.source)?.done || rt?.factory.machines.get(j.source)?.count
        if (!ready) j.time = Math.max(j.time, this.time + 0.5)
      }
    for (const j of this.jobs)
      if (j.status === 'Waiting' && j.deadline > 0 && this.time > j.deadline) j.status = 'Expired'
    dispatch([...this.states.values()], this.jobs, g, m, this.time)
  }
  step(p: Project, dt: number, rt?: Runtime) {
    this.adjustments = []
    this.grid = 0
    if (!this.last && !p.objects.some((x) => x.transit)) return
    if (this.last !== p.objects) {
      if (!this.last) this.init(p)
      else {
        this.graph = new Network(p.objects)
        this.last = p.objects
        const ids = new Set<string>()
        for (const o of p.objects.filter(isCar)) {
          ids.add(o.id)
          const s = this.states.get(o.id)
          if (!s) this.states.set(o.id, driver(o))
          else {
            s.c = o.transit.car
            s.o = o
            if (
              s.route.some(
                (e) => !this.graph.edges.some((x) => x.o.id === e.o.id && x.from.id === e.from.id),
              )
            )
              fail(s, 'Road closed')
          }
        }
        for (const k of this.states.keys()) if (!ids.has(k)) this.states.delete(k)
      }
    }
    this.time += dt
    const g = this.graph,
      m = p.mobility,
      list = [...this.states.values()]
    if (m.model === 'Aggregated') {
      for (const a of g.nodes.values()) {
        const r = a.transit.node
        if (!r.destination) continue
        const edges = g.route(a.id, r.destination, m.cost)
        if (!edges?.length) continue
        const limit = Math.min(...edges.map((x) => x.o.transit.road.capacity * x.o.transit.road.lanes))
        this.aggregate += (Math.min(limit, r.demand) * dt) / 3600
      }
      return
    }
    for (const o of g.nodes.values()) {
      const n = o.transit.node
      if (!n.signal) continue
      let ext = this.extension.get(o.id) ?? 0
      if (
        n.adaptive &&
        ((this.time + n.phase) % (2 * (n.green + n.yellow + n.clear + ext)) < dt ||
          !this.extension.has(o.id))
      ) {
        ext = Math.min(6, this.queues.get(o.id) ?? 0)
        this.extension.set(o.id, ext)
      }
      this.lights.set(
        o.id,
        [0, 1].map((axis) => signal(n, this.time, axis, rt?.electrical.plc.memory[n.plc], ext)),
      )
    }
    for (const s of list) {
      const c = s.c
      if (!c.available || (c.maintenance && s.elapsed >= c.maintenance)) {
        s.phase = 'Maintenance'
        s.d.v = 0
        continue
      }
      if (s.fault || this.time < s.until) continue
      if (c.load > c.payload) {
        fail(s, 'Payload')
        continue
      }
      if (!s.started) {
        s.started = true
        if (c.mode === 'Manual') s.phase = 'Manual'
        else if (c.mode === 'Charge') depot(s, g, m)
        else if (c.mode === 'Service') {
          if (!g.nodes.has(c.origin)) {
            fail(s, 'Origin')
            continue
          }
          s.pos.fromArray(g.nodes.get(c.origin)!.position)
          if (c.service === 'Bus') {
            s.phase = 'Bus'
            arrive(s, g, m, this.jobs, this.time)
          }
        } else plan(s, c.destination, g, m, c.mode === 'Park' ? 'Parking' : 'Driving')
      }
      if (c.mode === 'Service' && s.phase === 'Idle' && c.ev && soc(s) < 10) depot(s, g, m)
    }
    if (this.next <= this.time) {
      this.next = this.time + 0.5
      this.refresh(p, rt)
    }
    this.grid = supply(list, g, m, this.time, dt, this.adjustments)
    const slots = new Map<string, number>()
    for (const s of list)
      if (['Queued', 'Charging', 'Charged'].includes(s.phase)) {
        const n = g.nodes.get(s.current)
        if (n) {
          const k = slots.get(n.id) ?? 0
          slots.set(n.id, k + 1)
          s.pos.fromArray(n.position)
          s.pos.z += 4 + k * 3
        }
      }
    const targets: Target[] = list
      .filter(
        (x) => x.started && !['Queued', 'Charging', 'Charged', 'Idle', 'Arrived'].includes(x.phase),
      )
      .map(target)
    for (const x of p.objects) {
      const worker = rt?.safety.workers.get(x.id),
        body = rt?.physics?.bodies.get(x.id)
      if (!worker && !has(extras, x.kind) && !['Obstacle', 'Box', 'Sphere', 'Cylinder'].includes(x.kind))
        continue
      const pos =
          worker?.pos.clone() ?? (body ? new Vec().copy(body.translation()) : new Vec(...x.position)),
        size = worker || x.kind === 'Pedestrian' ? new Vec(0.6, 1.8, 0.6) : new Vec(...x.scale)
      targets.push({
        id: x.id,
        name: x.name,
        pos,
        velocity: new Vec(),
        box: new Box3().setFromCenterAndSize(
          pos.clone().add(new Vec(0, body ? 0 : size.y / 2, 0)),
          size,
        ),
      })
    }
    this.queues.clear()
    for (const [junction, id] of this.reserved) {
      const s = this.states.get(id),
        j = g.nodes.get(junction)
      if (
        !s ||
        !j ||
        (s.route[0]?.to.id !== junction && s.pos.distanceTo(new Vec(...j.position)) > 11) ||
        s.fault ||
        s.phase === 'Arrived'
      )
        this.reserved.delete(junction)
    }
    for (const s of list) {
      if (
        !s.started ||
        s.fault ||
        this.time < s.until ||
        ['Idle', 'Maintenance', 'Charged', 'Charging', 'Queued', 'Parked', 'Arrived'].includes(s.phase)
      )
        continue
      try {
        if (s.phase !== 'Manual' && !s.route.length) {
          arrive(s, g, m, this.jobs, this.time)
          continue
        }
        const near = targets.filter(
          (x) => x.id !== s.o.id && x.pos.distanceToSquared(s.pos) < Math.max(100, s.c.range + 12) ** 2,
        )
        s.sensor -= dt
        if (s.sensor <= 0) {
          sense(s, near, m)
          s.sensor = 1 / s.c.hz
        }
        this.drive(s, p, dt, near, rt)
      } catch (err) {
        fail(s, (err as Error).message)
      }
    }
  }
  drive(s: Driver, p: Project, dt: number, near: Target[], rt?: Runtime) {
    const c = s.c,
      d = s.d,
      m = p.mobility,
      manual = s.phase === 'Manual',
      e = s.route[0],
      r = e?.o.transit.road,
      dir = forward(s.yaw)
    if (c.ev && d.energy <= 0) return fail(s, 'Battery empty')
    const g = p.world.gravityOn ? Math.abs(p.world.gravity[1]) : 0,
      mu = friction(m, c, r?.friction),
      mass = c.mass + c.load + cargo(s) + occupants(s) * 75,
      decel = Math.max(0.1, Math.min(mu * g, c.brakeForce / mass, 5))
    let steer = c.steer,
      brake = c.brake / 100,
      throttle = c.throttle / 100,
      reverse = c.reverse,
      grade = m.slope * rad,
      limit = mps(c.target),
      gap = Infinity,
      lead = 0
    s.warning = c.ev && soc(s) < 10 ? 'Low SOC' : ''
    for (const x of near) {
      const delta = x.pos.clone().sub(s.pos),
        along = delta.dot(dir),
        side = Math.abs(delta.z * dir.x - delta.x * dir.z)
      if (Math.abs(delta.y) > 2.5) continue
      const half = (c.length + (x.driver?.c.length ?? x.box.getSize(new Vec()).x)) / 2,
        width = (c.width + (x.driver?.c.width ?? x.box.getSize(new Vec()).z)) / 2
      if (Math.abs(along) < half - 0.05 && side < width - 0.05) {
        if (x.driver) fail(x.driver, 'Collision')
        return fail(s, 'Collision · ' + x.name)
      }
      if (along < 0 && along > -7 && side < 4) s.warning = 'Blind spot'
      if (along > 0 && side < width + 0.25 && along - half < gap) {
        gap = along - half
        lead = Math.max(0, x.velocity.dot(dir))
      }
    }
    if (manual) {
      if (rt?.tracked === s.o.id) {
        if (keys.has('arrowup')) throttle = 1
        if (keys.has('arrowdown')) brake = 1
        if (keys.has('arrowleft')) steer = -c.limit
        if (keys.has('arrowright')) steer = c.limit
        if (keys.has('r')) {
          reverse = true
          throttle = 1
        }
        if (keys.has(' ')) brake = 1
      }
    } else {
      const remain = e.length - s.progress,
        t = e.curve.getTangentAt(clamp(s.progress / e.length, 0, 1))
      grade = Math.asin(t.y)
      const roadYaw = Math.atan2(t.z, t.x),
        look = point(e, s.progress + c.look, c.lane).sub(s.pos),
        dyaw = Math.atan2(look.z, look.x) - s.yaw
      steer = look.length() > 0.5 ? Math.atan2(2 * c.base * Math.sin(dyaw), look.length()) / rad : 0
      const ref = point(e, s.progress, c.lane)
      s.error = (s.pos.z - ref.z) * Math.cos(roadYaw) - (s.pos.x - ref.x) * Math.sin(roadYaw)
      if (Math.abs(s.error) > r.laneWidth / 2) s.warning = 'Lane departure'
      if (Math.abs(s.error) > r.laneWidth * 2) throw Error('Tracking')
      limit = Math.min(
        limit,
        mps(r.limit),
        Math.sqrt(2 * decel * m.visibility),
        Math.sqrt((3 * c.base) / Math.max(0.001, Math.abs(Math.tan(steer * rad)))),
      )
      const stopLine = remain - c.length / 2 - 4,
        light = this.lights.get(e.to.id)?.[e.axis],
        occupied = this.reserved.get(e.to.id)
      if (remain < Math.max(11, (d.v * d.v) / decel + 10) && !occupied && (!light || light === 'Green'))
        this.reserved.set(e.to.id, s.o.id)
      if (this.reserved.get(e.to.id) !== s.o.id && ((light && light !== 'Green') || !!occupied)) {
        limit = Math.min(limit, Math.sqrt(decel * Math.max(0, stopLine - 0.5)))
        if (d.v < 0.4 && remain < 15) {
          s.delay += dt
          this.queues.set(e.to.id, (this.queues.get(e.to.id) ?? 0) + 1)
          this.graph.delay.set(e.o.id, s.delay)
        }
      }
      if (s.route.length === 1)
        limit = Math.min(limit, Math.sqrt(2 * decel * Math.max(0.01, remain - 0.1)))
      if (c.acc) limit = Math.min(limit, Math.max(0, lead + (gap - 2 - d.v * c.following) * 0.65))
      const control = clamp((limit - d.v) * 2, -decel, c.maxAcc)
      throttle = clamp(
        (mass * (control + g * Math.sin(grade) + g * c.rolling) + 0.6125 * c.cd * c.area * d.v * d.v) /
          Math.max(1, c.force),
        0,
        1,
      )
      brake = clamp((-control * mass) / c.brakeForce, 0, 1)
      reverse = false
    }
    const danger =
      gap < Math.max(1, (d.v * d.v - lead * lead) / (2 * decel) + Math.max(0, d.v - lead) * 0.25)
    if (danger) {
      s.warning = 'FCW'
      if (c.aeb) {
        throttle = 0
        brake = 1
        s.warning = 'AEB'
      }
    }
    if (c.park || s.emergency) {
      brake = 1
      throttle = 0
    }
    if (brake > 0) throttle = 0
    const { dist, turn, slip } = dynamics(c, d, m, dt, {
      throttle,
      brake,
      steer,
      reverse,
      slope: grade,
      mu,
      gravity: g,
      load: mass - c.mass - c.load,
    })
    s.elapsed += dt
    if (s.aboard.length) s.paid += dt
    else if (c.mode === 'Service') s.empty += Math.abs(dist)
    s.pos.addScaledVector(forward(s.yaw + turn / 2 + slip), dist * Math.cos(grade))
    s.yaw += turn
    s.pos.y += dist * Math.sin(grade)
    if (!manual) {
      s.progress = clamp(s.progress + dist, 0, e.length)
      const center = point(e, s.progress, c.lane)
      s.pos.lerp(center, Math.min(1, dt * 3))
      s.pos.y = center.y
      if (
        e.length - s.progress < 0.15 &&
        (!this.lights.has(e.to.id) || this.reserved.get(e.to.id) === s.o.id)
      ) {
        s.current = e.to.id
        this.volume++
        this.counts.set(e.o.id, (this.counts.get(e.o.id) ?? 0) + 1)
        s.route.shift()
        s.progress = 0
        if (s.route.length) {
          const next = s.route[0],
            t = next.curve.getTangentAt(0)
          s.yaw = Math.atan2(t.z, t.x)
          s.pos.copy(point(next, 0, c.lane))
        } else {
          if (
            s.phase === 'Parking' &&
            [...this.states.values()].some(
              (x) => x !== s && x.phase === 'Parked' && x.current === s.current,
            )
          )
            return fail(s, 'Occupied')
          arrive(s, this.graph, m, this.jobs, this.time)
        }
      }
    }
    if (!s.trace.length || s.trace.at(-1)!.distanceTo(s.pos) > 0.8) {
      s.trace.push(s.pos.clone())
      if (s.trace.length > 400) s.trace.shift()
    }
  }
  render(p: Project, nodes: Map<string, Object3D>) {
    if (this.last) animate(this, p, nodes)
  }
  sample(id: string) {
    if (!this.last) return {}
    const s = this.states.get(id),
      list = [...this.states.values()],
      done = this.jobs.filter((j) => j.status === 'Done'),
      ready = this.jobs.filter((j) => j.status === 'Waiting' && j.time <= this.time),
      all = list.reduce((n, x) => n + x.d.travel, 0)
    const row: Record<string, number> = {
      Throughput: this.volume,
      'Aggregate trips ≈': this.aggregate,
      'Mean km/h': list.reduce((n, x) => n + Math.abs(x.d.v) * 3.6, 0) / (list.length || 1),
      Queue: Array.from(this.queues.values()).reduce((x, y) => x + y, 0),
      'Completed trips': done.length,
      Requests: this.jobs.filter((j) => j.time <= this.time).length,
      Waiting: ready.length,
      'Revenue ≈': done.reduce((n, j) => n + j.fare, 0),
      'Grid kW': this.grid,
      'Empty %': emptyRate(
        list.reduce((n, x) => n + x.empty, 0),
        all,
      ),
      'Idle cars': list.filter((x) => x.phase === 'Idle').length,
      'Road count': this.counts.get(id) ?? 0,
    }
    if (done.length) row['Mean wait s'] = done.reduce((n, j) => n + j.pickup - j.time, 0) / done.length
    return s
      ? {
          ...s.d.metrics,
          'Lateral m': s.error,
          'Driving s': s.elapsed,
          'Signal delay s': s.delay,
          Passengers: occupants(s),
          'Cargo kg': cargo(s),
          Trips: s.trips,
          'Utilization %': (100 * s.paid) / (s.elapsed || 1),
          Fault: +!!s.fault,
          ...(s.c.ev
            ? {
                'SOC %': soc(s),
                'Charging s': s.charging,
                'Grid kWh': s.charged,
                'Charge wait s': s.wait,
                'Charging cost': s.cost,
              }
            : {}),
          ...(s.rays.length ? { 'LiDAR m': Math.min(...s.rays) } : {}),
          ...row,
        }
      : row
  }
}
