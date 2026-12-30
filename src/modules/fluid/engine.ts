import type { Item, Project } from '../../core/project/model'
import type { Motion } from '../mechanical/Motion'
import type { Physics, Sample } from '../../core/physics/Physics'
import { type Fluid, type Sensor, has, pumps, valves } from './catalog'
import { tankStep, hydro, pumpRise, powered, force, area, gasDensity } from './calculations'
import { type Part, isPart, isTank, isPipe, capacity, tankArea, isCylinder } from './design'
import { network, conditions, solve, type Graph, type Solution, type Reading } from './network'
export function measurement(s: Sensor, r: Sample) {
  const [key, u, factor, alt] = (
    {
      Pressure: ['Inlet kPa', 'kPa', 0.01, 'bar'],
      Flow: ['Flow L/s', 'L/s', 3.6, 'm³/h'],
      Temperature: ['Temperature °C', '°C', 1, 'K'],
      Level: ['Level m', 'm', 100, 'cm'],
      'Differential pressure': ['Δp kPa', 'kPa', 1000, 'Pa'],
      Velocity: ['Velocity m/s', 'm/s', 3.6, 'km/h'],
    } as const
  )[s.type]
  if (!(key in r)) return
  const value =
    (s.alternate ? r[key] * factor + (alt === 'K' ? 273.15 : 0) : r[key]) * (1 + s.error / 100)
  return { id: s.id, name: s.name, unit: s.alternate ? alt : u, value, alarm: value >= s.threshold }
}
export class FluidEngine {
  graph?: Graph
  solution?: Solution
  state = conditions()
  issues: string[] = []
  error = ''
  age = 0
  energy = 0
  power = 0
  total = 0
  ms = 0
  air = 0
  distance = new Map<string, number>()
  last?: Item[]
  config?: Fluid
  changed = true
  update(p: Project, motion: Motion) {
    if (this.last === p.objects && this.config === p.fluid) return
    const old = this.graph
    this.last = p.objects
    this.config = p.fluid
    this.error = ''
    this.solution = undefined
    this.graph = undefined
    this.changed = true
    const parts = p.objects.filter(isPart)
    if (!parts.length) return
    this.graph = network(parts)
    for (const o of parts) {
      const prior = old?.index.get(o.id)
      if (
        isTank(o) &&
        (!prior ||
          prior.equipment.initial !== o.equipment.initial ||
          prior.line.fault !== o.line.fault ||
          prior.line.pressure !== o.line.pressure)
      ) {
        const max = capacity(o)
        this.state.volume.set(
          o.id,
          Math.min(
            max,
            o.line.fault === 'Low level'
              ? 0.04 * max
              : o.line.fault === 'Overflow'
                ? max
                : o.equipment.initial,
          ),
        )
        this.state.receiver.set(o.id, o.line.pressure * 1000)
      }
      if (isCylinder(o) && !prior)
        this.state.stroke.set(o.id, o.line.direction === 'Retract' ? o.line.stroke : 0)
      if (powered(o))
        this.state.rpm.set(
          o.id,
          o.equipment.motor ? Math.abs(motion.state.get(o.equipment.motor)?.rpm ?? 0) : o.equipment.rpm,
        )
    }
  }
  step(p: Project, dt: number, motion: Motion, ph?: Physics) {
    try {
      this.update(p, motion)
      const g = this.graph,
        f = p.fluid,
        s = this.state
      if (!g || this.error) return
      this.age += dt
      for (const o of g.nodes)
        if (o.equipment.motor) {
          const rpm = Math.abs(motion.state.get(o.equipment.motor)?.rpm ?? 0)
          if (s.rpm.get(o.id) !== rpm) {
            this.changed = true
            s.rpm.set(o.id, rpm)
          }
        }
      if (!this.solution || (this.changed && this.age >= 0.05 - 1e-9)) {
        const start = performance.now()
        this.solution = solve(g, f, s, this.solution?.x)
        this.ms = performance.now() - start
        this.age = 0
        this.changed = false
      }
      const r = this.solution
      this.issues = []
      this.power = this.total = 0
      for (const o of g.index.values()) {
        const k = o.id,
          l = o.line,
          v = this.reading(k),
          e = o.equipment,
          flag = (msg: string) => this.issues.push(msg + '|' + o.name)
        if (l.fault !== 'Normal') flag(l.fault)
        if (v && Math.max(v.pin + v.rise, v.pout) > l.maxPressure * 1000) flag('Abnormal pressure')
        if (f.temp > l.maxTemp) flag('Temperature limit')
        if (isPipe(o) && v) {
          this.distance.set(k, (this.distance.get(k) ?? 0) + v.v * dt)
          if (v.re > 1e8 || l.roughness / 1000 / l.diameter > 0.05) flag('Friction range')
        }
        if (o.kind === 'Outlet') this.total += r.net.get(k) ?? 0
        if (powered(o) && v) {
          this.power += Math.max(0, v.rise * v.q) / l.efficiency
          if (v.pin + f.ambient < 20000) flag('Cavitation warning')
        }
        if (isTank(o)) {
          const net = r.net.get(k) ?? 0
          if (o.kind === 'Air Receiver') {
            const current = s.receiver.get(k) ?? 0
            s.receiver.set(k, current + (net * dt * f.ambient) / capacity(o))
            this.changed = true
          } else {
            const max = capacity(o),
              prev = s.volume.get(k) ?? 0,
              rate =
                net +
                (e.valve ? e.inlet : 0) -
                (e.discharge ? e.outlet : 0) +
                (l.fault === 'Overflow' ? 10 : 0)
            const result = tankStep(prev, rate, dt, max)
            s.volume.set(k, result.volume)
            if (result.volume !== prev) this.changed = true
            if (result.overflow > 0) flag('Overflow')
            if ((result.volume / max) * 100 <= l.low) flag('Low level')
            if ((result.volume / max) * 100 >= l.high) flag('High level')
          }
        }
        if (isCylinder(o) && v && !v.closed) {
          const pos = s.stroke.get(k) ?? 0,
            sign = v.dir === 'Retract' ? -1 : 1
          const speed =
            Math.max(0, v.mass / (f.medium === 'Air' ? gasDensity(v.pin + f.ambient, f.temp) : f.rho)) /
            v.A
          const next = Math.max(0, Math.min(l.stroke, pos + sign * dt * speed))
          s.stroke.set(k, next)
          if (f.medium === 'Air') this.air += Math.max(0, v.rate) * dt
          if (next === l.stroke || next === 0) {
            this.changed = true
            this.age = 0.05
          }
          const body = ph?.bodies.get(l.payload)
          if (body?.isDynamic() && p.world.enabled && speed > 0) {
            const push = force(v.deviceDrop, v.A)
            const impulse = Math.max(
              0,
              Math.min((push - l.load) * dt, (speed - sign * body.linvel().x) * body.mass()),
            )
            body.applyImpulse({ x: sign * impulse, y: 0, z: 0 }, true)
          }
        }
        if (o.kind === 'Hydraulic Motor' && v)
          this.distance.set(
            k,
            (this.distance.get(k) ?? 0) + ((v.q * dt * 1e6) / l.displacement) * 2 * Math.PI,
          )
      }
      if (!g.nodes.some((o) => o.kind === 'Outlet'))
        this.total = Math.max(0, ...[...r.readings.values()].map((x) => Math.abs(x.rate)))
      this.energy += this.power * dt
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Input'
      this.solution = undefined
      this.issues = []
    }
  }
  reading(k: string): Reading | undefined {
    const edge = this.graph?.outgoing.get(k)?.[0] ?? this.graph?.incoming.get(k)?.[0]
    return this.solution?.readings.get(edge?.o.id ?? k)
  }
  values(o: Part): Sample {
    const f = this.config,
      r = this.solution
    if (!r || !f) return {}
    const v = this.reading(o.id),
      k = o.id,
      p = o.line
    const pin = r.pressure.get(k) ?? (v ? v.pin + v.rise - v.deviceDrop : 0),
      pout = isPipe(o)
        ? (v?.pout ?? 0)
        : v && this.graph?.outgoing.has(k)
          ? pin + v.rise - v.deviceDrop
          : pin
    const out: Sample = {
      'Inlet kPa': pin / 1000,
      'Outlet kPa': pout / 1000,
      'Δp kPa': (pin - pout) / 1000,
      'Absolute kPa': (pin + f.ambient) / 1000,
      'Temperature °C': f.temp,
    }
    if (v) {
      Object.assign(out, {
        'Flow L/s': v.q * 1000,
        'Mass kg/s': v.mass,
        'Velocity m/s': v.v,
        Re: v.re,
        'Area m²':
          v.A && isCylinder(o)
            ? v.A
            : area(
                isPipe(o)
                  ? p.diameter
                  : (this.graph?.outgoing.get(k)?.[0]?.o.line.diameter ?? p.diameter),
              ),
        'Density kg/m³': v.rho,
        'Darcy f': v.f,
        'Friction Pa': v.major,
        'Local Pa': v.minor,
        'Elevation Pa': v.elevation,
      })
      if (powered(o))
        Object.assign(out, {
          'Head m': v.rise / (9.81 * v.rho),
          'Efficiency %': p.efficiency * 100,
          'Hydraulic W': v.rise * v.q,
          'Input W ≈': Math.max(0, v.rise * v.q) / p.efficiency,
          'Pump RPM': v.speed,
        })
      if (has(valves, o.kind)) out['Opening %'] = 100 * v.u
      if (isCylinder(o))
        Object.assign(out, {
          'Stroke m': this.state.stroke.get(k) ?? 0,
          'Force N': force(v.deviceDrop, v.A),
          'Rod m/s': v.closed
            ? 0
            : ((v.dir === 'Retract' ? -1 : 1) * v.mass) /
              (f.medium === 'Air' ? gasDensity(v.pin + f.ambient, f.temp) : f.rho) /
              v.A,
          'ΔP Q W': v.deviceDrop * v.q,
        })
      if (o.kind === 'Hydraulic Motor') out['Motor RPM'] = (v.q * 60e6) / p.displacement
      if (p.fault === 'Leak') out['Leak L/s'] = Math.abs(v.q) * 100
    }
    if (isTank(o)) {
      out['Net L/s'] = r.net.get(k) ?? 0
      if (o.kind !== 'Air Receiver') {
        const volume = this.state.volume.get(k) ?? 0
        out['Tank L'] = volume
        out['Level m'] = volume / 1000 / tankArea(o)
        out['Hydrostatic Pa'] = hydro(f.rho, out['Level m'])
      }
    }
    return out
  }
  sample(k: string): Sample {
    if (!this.solution || !this.graph) return {}
    const o = this.graph.index.get(k) ?? this.graph.nodes[0],
      out: Sample = {
        ...this.values(o),
        'Total ref L/s': this.total,
        'Power W ≈': this.power,
        'Energy J': this.energy,
        'Solver ms': this.ms,
        Residual: this.solution.error,
      }
    if (this.config?.medium === 'Air') out['Air ref L'] = this.air
    for (const n of this.graph.index.values())
      if (n.line.sensors.length) {
        const values = this.values(n)
        for (const s of n.line.sensors) {
          const a = measurement(s, values)
          if (a) {
            out['S ' + s.id.slice(0, 6) + ' ' + a.unit] = a.value
            if (a.alarm) out['Alarm ' + s.id.slice(0, 6)] = 1
          }
        }
      }
    return out
  }
  curve(o: Part) {
    const g = this.graph,
      f = this.config
    if (!g || !f || !this.solution || !has(pumps, o.kind) || f.medium === 'Air') return []
    const rpm = this.state.rpm.get(o.id) ?? 0
    return Array.from({ length: 21 }, (_, i) => {
      const rate = (((o.line.ratedFlow * i) / 10) * rpm) / o.line.rated,
        H = pumpRise(o, rate / 1000, rpm, f) / hydro(f.rho, 1)
      try {
        const r = solve(g, f, this.state, undefined, 35, { id: o.id, rate }),
          e = g.outgoing.get(o.id)![0],
          v = r.readings.get(e.o.id)!
        return {
          Q: +rate.toFixed(3),
          Pump: H,
          System: (v.pout - v.pin + v.elevation + v.loss) / hydro(f.rho, 1),
        }
      } catch {
        return { Q: rate, Pump: H }
      }
    })
  }
}
