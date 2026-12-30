import { Vector3, Box3, Line3, type Object3D } from 'three'
import type { Project, Item } from '../../core/project/model'
import type { Runtime } from '../../core/simulation/Runtime'
import { scan } from '../../core/simulation/range'
import { request } from '../transportation/catalog'
import { kWh } from '../electrical/calculations'
import { estimate, clamp, polar, aero, induced, rad, business } from './physics'
import type { Plane } from './catalog'
import { animate } from './view'
const vec = (o: Item) => new Vector3(...o.position)
export function assign(p: Project, c: Plane) {
  if (
    !c.passenger.trim() ||
    p.objects.some((x) => x.air?.plane?.passenger === c.passenger && x.air.plane.mode === 'Route')
  )
    return
  for (const o of p.objects) {
    const v = o.air?.plane
    if (!v || v.mode !== 'Hover' || v.architecture === 'Wing' || v.origin !== c.origin) continue
    const plane: Plane = {
      ...v,
      mode: 'Route',
      people: c.people,
      cargoKg: c.cargoKg,
      passenger: c.passenger,
      via: c.via,
      destination: c.destination,
      departS: c.departS,
      fare: c.fare,
    }
    if (!initial(o, plane, p).fault) return { ...o, air: { ...o.air!, plane } }
  }
}
export function initial(o: Item, c: Plane, p: Project) {
  const children = p.objects.filter((x) => x.air?.parent === o.id),
    extra = children.reduce((v, x) => v + x.air!.kg, 0),
    cg = children.reduce((v, x) => v.addScaledVector(vec(x), x.air!.kg), new Vector3())
  const targets = [c.via, c.destination].filter(Boolean).map((k) => p.objects.find((x) => x.id === k)),
    path = [vec(o), ...targets.flatMap((x) => (x ? [vec(x)] : []))],
    length = path.slice(1).reduce((n, v, i) => n + Math.hypot(v.x - path[i].x, v.z - path[i].z), 0)
  const g = p.world.gravityOn ? Math.abs(p.world.gravity[1]) : 0,
    plan = estimate(
      c,
      p.sky,
      extra,
      g,
      length,
      Math.atan2(path.at(-1)!.z - o.position[2], path.at(-1)!.x - o.position[0]),
    ),
    route = c.mode === 'Route'
  const restricted = p.objects
    .filter((x) => x.kind === 'Restricted Zone' && x.air?.zone)
    .some((x) => {
      const z = x.air!.zone!,
        pt = vec(x).setY(0)
      return (
        z.floorM <= c.heightM &&
        z.ceilingM >= c.heightM &&
        path
          .slice(1)
          .some(
            (v, i) =>
              new Line3(path[i].clone().setY(0), v.clone().setY(0))
                .closestPointToPoint(pt, true, new Vector3())
                .distanceTo(pt) <= z.radiusM,
          )
      )
    })
  const fault =
    c.maintenance || c.hours >= c.inspectH
      ? 'Maintenance'
      : c.people > c.seats
        ? 'Seats'
        : plan.mass > c.maxKg || plan.payload > c.payloadKg
          ? 'Overload'
          : c.mode === 'Charge'
            ? ''
            : !g
              ? 'Gravity'
              : c.cruiseMS > c.limitMS
                ? 'Speed limit'
                : route &&
                    (c.architecture === 'Wing' ||
                      !length ||
                      targets.includes(undefined) ||
                      !targets.at(-1)?.air?.port ||
                      !p.objects.some((x) => x.id === c.origin && x.air?.port) ||
                      c.origin === c.destination)
                  ? 'Route'
                  : route && restricted
                    ? 'Restricted'
                    : c.architecture !== 'Wing' && plan.maxT < plan.W
                      ? 'Thrust'
                      : plan.available <= 0 ||
                          (route && (plan.need > plan.available || plan.ground <= 0))
                        ? 'Energy / wind'
                        : ''
  return {
    o,
    c,
    plan,
    cg: cg.divideScalar(plan.mass),
    pos: vec(o),
    path,
    index: 1,
    fault,
    phase: fault ? 'Unavailable' : 'Parked',
    elapsed: 0,
    energy: (plan.usable * c.soc) / 100,
    spent: 0,
    distance: 0,
    v: c.architecture === 'Wing' ? c.cruiseMS : 0,
    vy: 0,
    yaw: c.heading * rad,
    pitch: 0,
    roll: 0,
    tilt: 0,
    spin: 0,
    power: 0,
    temp: c.tempC,
    prepared: false,
    done: false,
    depart: 0,
    arrival: 0,
    wait: 0,
    grid: 0,
    cost: 0,
    close: false,
    nextScan: 0,
    sensor: {} as Record<string, number>,
    metrics: {} as Record<string, number>,
    log: {} as Record<string, { s: number; kWh: number; m: number; alt: number }>,
    transfer: 0,
    finish: 0,
    totalFare: 0,
  }
}
export type Flight = ReturnType<typeof initial>
const phase = (s: Flight, k: string) => {
  if (s.phase !== k) {
    s.phase = k
    s.elapsed = 0
  }
}
const abort = (s: Flight, msg: string) => {
  s.fault = msg
  phase(s, 'Cancelled')
}
export class AviationEngine {
  states = new Map<string, Flight>()
  slots = new Map<string, Set<string>>()
  time = 0
  adjustments: ((cut: number) => void)[] = []
  grid = 0
  terminal = 0
  energy = 0
  peak = 0
  padSeconds = 0
  padCapacity = 0
  aggregate = 0
  queued = 0
  step(p: Project, dt: number, rt?: Runtime) {
    const w = p.sky,
      planes = p.objects.filter((x) => x.air?.plane)
    this.adjustments = []
    this.grid = this.terminal = this.queued = 0
    const ids = new Set(planes.map((x) => x.id))
    for (const key of this.states.keys())
      if (!ids.has(key)) {
        this.states.delete(key)
        for (const slots of this.slots.values()) slots.delete(key)
      }
    if (!planes.length && !p.objects.some((x) => x.air?.port)) return
    this.time += dt
    for (const o of planes)
      if (!this.states.has(o.id)) this.states.set(o.id, initial(o, o.air!.plane!, p))
    const fleet = [...this.states.values()]
    if (w.mode === 'Network' && fleet.length) {
      const b = business(w.market, fleet[0].c)
      this.aggregate = (b.passengers * this.time) / 86400
      return
    }
    const ports = new Map(p.objects.flatMap((x) => (x.air?.port ? [[x.id, x.air.port] as const] : []))),
      busy = new Map<string, number>(),
      loads = new Map<string, number>()
    for (const [id, a] of ports) {
      const base = a.hvacKW + a.lightingKW + a.serviceKW
      this.terminal += base
      loads.set(id, base)
      if (!this.slots.has(id)) this.slots.set(id, new Set())
    }
    const free = (s: Flight) => {
      for (const ids of this.slots.values()) ids.delete(s.o.id)
    }
    for (const s of fleet) {
      const c = planes.find((o) => o.id === s.o.id)?.air?.plane ?? s.c
      if (
        c !== s.c &&
        (
          [
            'people',
            'cargoKg',
            'architecture',
            'origin',
            'destination',
            'via',
            'packKWh',
            'health',
            'maintenance',
            'seats',
            'soc',
            'maxKg',
            'payloadKg',
            'reserve',
          ] as const
        ).some((k) => c[k] !== s.c[k])
      )
        abort(s, 'Design changed · Stop and Run')
      s.c = c
      const a = ports.get(c.origin),
        b = ports.get(c.destination),
        route = c.mode === 'Route',
        ground = rt?.transport.jobs.find((x) => x.id === c.inbound)
      s.elapsed += dt
      s.close = false
      if (s.fault) {
        free(s)
        continue
      }
      if (s.phase === 'Parked' && route && c.precharge && !s.prepared) phase(s, 'Charging')
      if (s.phase === 'Parked') {
        if (this.time < c.departS || (c.inbound && ground?.status !== 'Done')) continue
        if (c.mode === 'Charge') {
          if (!a) {
            abort(s, 'No port')
            continue
          }
          phase(s, 'Charging')
        } else {
          if (w.visibilityM < 100 || w.windMS > c.limitMS || a?.closed || (route && b?.closed)) {
            abort(s, 'Weather / closed')
            continue
          }
          if (route) {
            const ids = [c.origin, c.destination]
            if (ids.some((k) => (this.slots.get(k)?.size ?? Infinity) >= (ports.get(k)?.pads ?? 0))) {
              s.wait += dt
              this.queued++
              continue
            }
            ids.forEach((k) => this.slots.get(k)!.add(s.o.id))
          }
          s.depart = this.time
          s.transfer = ground ? this.time - ground.finish : 0
          phase(s, 'Boarding')
        }
      }
      if (s.phase === 'Boarding') {
        if (s.elapsed >= 1) phase(s, 'Pre-flight')
        continue
      }
      if (s.phase === 'Pre-flight') {
        if (s.elapsed >= 1) phase(s, c.architecture === 'Wing' ? 'Cruise' : 'Takeoff')
        continue
      }
      if (s.phase === 'Disembarking') {
        if (s.elapsed < (b?.turnS ?? 1)) continue
        free(s)
        s.done = true
        s.arrival = this.time
        s.totalFare = c.people * c.fare + (ground?.fare ?? 0)
        if (c.outbound && rt) {
          const dest = p.objects.find((x) => x.transit?.car?.origin === c.outbound)?.transit?.car
            ?.destination
          if (dest)
            rt.transport.enqueue(
              request.parse({
                id: s.o.id,
                passenger: c.passenger,
                people: c.people,
                origin: c.outbound,
                destination: dest,
                time: this.time,
              }),
            )
          else {
            abort(s, 'Transfer')
            continue
          }
        } else s.finish = this.time
        phase(s, b ? 'Charging' : 'Complete')
      }
      if (s.done && c.outbound && !s.finish) {
        const j = rt?.transport.jobs.find((x) => x.id === s.o.id)
        if (j?.status === 'Done') {
          s.finish = j.finish
          s.totalFare += j.fare
        }
      }
      if (s.phase === 'Complete') continue
      if (s.phase === 'Charging') {
        const id = s.done ? c.destination : c.origin,
          h = ports.get(id),
          n = busy.get(id) ?? 0
        if (s.energy >= s.plan.usable - 1e-8) {
          if (!s.done && route && c.precharge) {
            s.prepared = true
            phase(s, 'Parked')
          } else phase(s, 'Complete')
          continue
        }
        if (
          !h ||
          h.closed ||
          !h.chargers ||
          !c.chargeKW ||
          !h.chargerKW ||
          h.limitKW <= h.hvacKW + h.lightingKW + h.serviceKW
        ) {
          abort(s, 'No charging capacity')
          continue
        }
        const load = loads.get(id)!,
          kw = Math.min(
            h.chargerKW,
            c.chargeKW,
            h.limitKW - load,
            ((s.plan.usable - s.energy) * 3600) / dt / c.chargeEfficiency,
          )
        if (n >= h.chargers || kw <= 0) {
          this.queued++
          s.wait += dt
          continue
        }
        busy.set(id, n + 1)
        loads.set(id, load + kw)
        this.grid += kw
        const e = (kw * dt) / 3600
        s.energy += e * c.chargeEfficiency
        s.grid += e
        s.cost += e * h.rate
        this.adjustments.push((cut) => {
          s.energy -= e * c.chargeEfficiency * cut
          s.grid -= e * cut
          s.cost -= e * h.rate * cut
        })
        continue
      }
      this.fly(s, p, dt)
    }
    for (const [id, port] of ports) {
      this.padCapacity += port.pads * dt
      this.padSeconds += (this.slots.get(id)?.size ?? 0) * dt
    }
    this.energy += ((this.grid + this.terminal) * dt) / 3600
    this.peak = Math.max(this.peak, this.grid + this.terminal)
    for (let i = 0; i < fleet.length; i++)
      for (let j = 0; j < i; j++)
        if (fleet[i].pos.y > 1 && fleet[i].pos.distanceTo(fleet[j].pos) < w.separationM)
          fleet[i].close = fleet[j].close = true
  }
  private fly(s: Flight, p: Project, dt: number) {
    const { c, plan: h, pos } = s,
      w = p.sky,
      wing = c.architecture === 'Wing',
      manual = c.mode === 'Manual',
      route = c.mode === 'Route',
      to = s.path[s.index],
      d = to ? Math.hypot(to.x - pos.x, to.z - pos.z) : 0
    if (route && (!to || wing)) {
      abort(s, 'VTOL route required')
      return
    }
    const landing = c.mode === 'Land' || ['Descent', 'Approach', 'Landing'].includes(s.phase)
    if (!landing && !wing && s.phase === 'Takeoff' && pos.y > 1) phase(s, 'Climb')
    if (!landing && (s.phase === 'Climb' || s.phase === 'Takeoff') && pos.y >= c.heightM - 0.5)
      phase(s, 'Hover')
    if (!landing && s.phase === 'Hover' && s.elapsed > 1 && (route || c.mode === 'Hold'))
      phase(s, 'Transition')
    if (!landing && route && ['Transition', 'Cruise'].includes(s.phase) && d < 1) {
      if (s.index < s.path.length - 1) {
        s.index++
        return
      }
      phase(s, 'Descent')
    }

    if (c.mode === 'Land' && !['Descent', 'Approach', 'Landing'].includes(s.phase)) phase(s, 'Descent')
    if (s.phase === 'Descent' && pos.y < 6) phase(s, 'Approach')
    if (s.phase === 'Approach' && pos.y < 1) phase(s, 'Landing')
    const down = ['Descent', 'Approach', 'Landing'].includes(s.phase),
      forward = ['Transition', 'Cruise'].includes(s.phase)
    const angle = route && to ? Math.atan2(to.z - pos.z, to.x - pos.x) : c.heading * rad,
      prev = s.yaw
    s.yaw += manual
      ? (c.rudder + s.roll * 0.3) * dt * rad
      : clamp(Math.atan2(Math.sin(angle - s.yaw), Math.cos(angle - s.yaw)), -dt * 1.6, dt * 1.6)
    s.roll += (c.aileron - s.roll) * dt * 3
    s.pitch += (c.elevator - s.pitch) * dt * 3
    const wind = (w.windMS + w.gustMS * Math.sin(this.time)) * Math.cos(w.windDeg * rad - s.yaw),
      air = Math.abs(s.v - wind),
      { cl, cd } = polar(c, c.alpha + s.pitch),
      a = aero(w.density, air, c.areaM2, c.architecture === 'Multi' ? 0 : cl, cd)
    const target = manual
      ? c.throttle * c.limitMS
      : forward
        ? route
          ? Math.min(c.cruiseMS, Math.min(1.1 * d, Math.sqrt(4 * d))) *
            Math.max(0, Math.cos(angle - s.yaw))
          : c.cruiseMS
        : 0
    const lift = manual ? a.lift : Math.min(a.lift, h.W),
      vy = manual
        ? c.climbMS
        : down
          ? -Math.min(3, Math.max(0.4, pos.y))
          : clamp(c.heightM - pos.y, -4, 4)
    let vertical = wing
        ? 0
        : Math.max(0, (h.W - lift + h.mass * (vy - s.vy) * 2) / Math.max(0.25, Math.cos(s.roll * rad))),
      thrust = clamp((target - s.v) * h.mass + a.drag, -4 * h.mass, h.maxT)
    const shaft =
        induced(vertical, w.density, h.disk) +
        Math.max(0, thrust) * Math.max(air, 5) +
        Math.max(0, s.vy) * vertical,
      scale = Math.min(
        1,
        (Math.min(c.motorKW, Math.max(0, c.dischargeKW - c.auxKW)) * 1000 * c.efficiency) /
          Math.max(1, shaft),
        h.maxT / Math.max(1, Math.hypot(vertical, Math.max(0, thrust))),
      )
    vertical *= scale
    if (thrust > 0) thrust *= scale
    s.tilt = c.architecture === 'Tilt' ? Math.atan2(Math.max(0, thrust), vertical) : 0
    s.power = (shaft * scale) / 1000 / c.efficiency + c.auxKW
    const used = Math.min(s.energy, kWh(s.power * 1000, dt))
    s.energy -= used
    s.spent += used
    s.temp += dt * (0.0002 * s.power - 0.005 * (s.temp - w.temperatureC))
    const ax = (thrust - a.drag) / h.mass,
      ay = (vertical * Math.cos(s.roll * rad) + lift - h.W) / h.mass
    s.v = clamp(s.v + ax * dt, 0, c.limitMS)
    s.vy = clamp(s.vy + ay * dt, -100, 100)
    const dx = s.v * dt
    pos.x += dx * Math.cos(s.yaw)
    pos.z += dx * Math.sin(s.yaw)
    pos.y = Math.max(0, pos.y + s.vy * dt)
    s.distance += dx
    s.spin += ((dt * c.rpm * Math.PI) / 30) * (c.reverse ? -1 : 1)
    if (s.phase === 'Transition' && s.v >= 0.85 * c.cruiseMS) phase(s, 'Cruise')
    const l = (s.log[s.phase] ??= { s: 0, kWh: 0, m: 0, alt: 0 })
    l.s += dt
    l.kWh += used
    l.m += dx
    l.alt = pos.y
    s.metrics = {
      'Airspeed m/s': air,
      'Ground m/s': s.v,
      'Altitude m': pos.y,
      ft: pos.y / 0.3048,
      kt: air / 0.514444,
      'Climb m/s': s.vy,
      Pitch: s.pitch,
      Roll: s.roll,
      Heading: s.yaw / rad,
      'Turn °/s': (s.yaw - prev) / dt / rad,
      'Acceleration m/s²': ax,
      'Lift N': lift,
      'Drag N': a.drag,
      'Rotor N': vertical,
      'Thrust N': thrust,
      'Weight N': h.W,
      'Power kW': s.power,
      'Torque Nm': c.rpm ? ((s.power - c.auxKW) * 1000 * c.efficiency * 30) / Math.PI / c.rpm : 0,
      'Current A': (s.power * 1000) / c.voltage,
      'Speed error': target - s.v,
      'Altitude error': (down ? 0 : c.heightM) - pos.y,
      'Tilt °': s.tilt / rad,
    }
    if (w.mode === 'Engineering' && this.time >= s.nextScan) {
      s.nextScan = this.time + c.sensorS
      const boxes = p.objects
        .filter((o) => o.kind === 'Box')
        .map((o) => new Box3().setFromCenterAndSize(vec(o), new Vector3(...o.scale)))
      s.sensor = {
        'GPS X': pos.x + c.bias,
        'GPS Z': pos.z + c.bias,
        'Radar alt': pos.y + c.bias,
        'IMU Y': ay + c.bias,
        'LiDAR m': Math.min(...scan(pos, -s.yaw, 1, 150, 0, boxes)),
      }
    }
    if (s.energy <= (h.usable * c.reserve) / 100) abort(s, 'Reserve')
    else if (
      !Number.isFinite(pos.length()) ||
      (this.time - s.depart > Math.max(300, h.seconds * 5) && route)
    )
      abort(s, 'Tracking')
    else if (pos.y <= 0 && down) {
      s.v = s.vy = s.power = 0
      phase(s, 'Disembarking')
    } else if (pos.y <= 0 && s.vy < 0) abort(s, 'Ground contact')
  }
  render(p: Project, nodes: Map<string, Object3D>) {
    for (const s of this.states.values()) animate(s, nodes, p)
  }
  sample(id: string) {
    const all = [...this.states.values()],
      s = this.states.get(id),
      done = all.filter((x) => x.done)
    if (!all.length) return {}
    return {
      Flights: done.length,
      'Air passengers': done.reduce((n, x) => n + x.c.people, 0),
      'Air revenue': done.reduce((n, x) => n + x.c.people * x.c.fare, 0),
      Cancelled: all.filter((x) => x.fault).length,
      'Pad reserved %': this.padCapacity ? (100 * this.padSeconds) / this.padCapacity : 0,
      'Delayed flights': all.filter((x) => x.wait > 0 && !x.done).length,
      'Airborne s': s ? Object.values(s.log).reduce((n, x) => n + x.s, 0) : 0,
      'Pad / charger queue': this.queued,
      'Air charge kW': this.grid,
      'Terminal kW': this.terminal,
      'Port kWh': this.energy,
      'Peak kW': this.peak,
      'Network pax ≈': this.aggregate,
      ...(s && {
        ...s.metrics,
        ...s.sensor,
        'Flight m': s.distance,
        'Flight kWh': s.spent,
        'Battery kWh': s.energy,
        'Air SOC %': (100 * s.energy) / s.plan.usable,
        'Battery °C': s.temp,
        'Wait s': s.wait,
        'Charge kWh': s.grid,
        'Charge cost': s.cost,
        'Transfer s': s.transfer,
        'Door to door s': s.finish,
        'Total fare': s.totalFare,
        Conflict: +s.close,
      }),
    }
  }
}
