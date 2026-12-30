import { PLC } from '../../modules/electrical/plc'
import { control } from '../../modules/electrical/catalog'
import type { Project, Item } from '../project/model'
import { graph } from './graph'
import { DataBus, convert, type Reading } from './units'
import { defaults } from './schema'
import { balance, random, root } from './scheduler'
type Row = Record<string, number>
export const heat = (m: number, cp: number, dT: number) => m * cp * dT
export const expansion = (a: number, l: number, dT: number) => a * l * dT
export const ohmic = (i: number, r: number) => i * i * r
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
const zero = () => ({ input: 0, output: 0, loss: 0, stored: 0, massIn: 0, massOut: 0, massStored: 0 })
export class Kernel {
  bus = new DataBus()
  net: ReturnType<typeof graph>
  seed: number
  time = 0
  totals = zero()
  metrics: Row = {}
  states = new Map<string, Row>()
  previous = new Map<string, Reading>()
  current = ''
  private configs = new Map<string, ReturnType<typeof control.parse>>()
  constructor(public project: Project) {
    this.net = graph(project)
    this.seed = project.system.seed
    if (this.net.issues.length) {
      const x = this.net.issues[0]
      throw Error(x.code + ' ' + x.id + ' · ' + x.detail)
    }
  }
  input(id: string, key: string, fallback?: number) {
    const e = this.net.inputs.get(id + ':' + key)
    if (!e) {
      if (fallback !== undefined) return fallback
      throw Error('MISSING_INPUT ' + id + ' ' + key)
    }
    const name = e.from + ':' + e.out,
      to = this.net.registry.get(id + ':' + key)!
    const r = (e.delayed ? this.previous : this.bus.data).get(name)
    if (!r && e.delayed && this.time === 0) return e.initial
    if (!r) throw Error('MISSING_SENSOR ' + name)
    const v = convert(r.value, r.unit, to.unit)
    if (v < to.min || v > to.max) throw Error('RANGE ' + to.id)
    return v
  }
  emit(o: Item, name: string, value: number, time: number) {
    const port = this.net.registry.get(o.id + ':' + name)!
    if (value < port.min || value > port.max) throw Error('PORT_RANGE ' + port.id)
    this.bus.publish(port.id, { source: o.id, unit: port.unit, value, domain: port.domain, time })
  }
  step(dt: number) {
    const t = this.totals,
      sys = this.project.system,
      now = this.time + dt
    let power = 0,
      output = 0,
      loss = 0,
      stored = 0,
      iterations = 0,
      error = 0,
      flow = 0,
      cooling = 0,
      peak = 0,
      pressure = 0
    const loads = new Map<string, number>()
    // Propagate requested load upstream before sending actual power downstream.
    for (const o of [...this.net.sorted].reverse()) {
      const c = o.coupled!,
        feed = this.net.inputs.get(o.id + ':feed')
      let factor = loads.get(o.id) ?? 1
      if (c.role === 'Motor') factor *= c.rpm ? c.load : 0
      if (c.role === 'Pump') factor *= c.valve
      if (feed) loads.set(feed.from, factor)
    }
    for (const o of this.net.sorted) {
      this.current = o.id
      const c = o.coupled!,
        id = o.id,
        s = this.states.get(id) ?? {},
        mat = [...sys.materials, ...defaults].find((m) => m.name === c.material) ?? defaults[0]
      this.states.set(id, s)
      const read = (k: string, d?: number) => this.input(id, k, d)
      const send = (k: string, x: number) => {
        s[k] = x
        this.emit(o, k, x, now)
        const port = this.net.registry.get(id + ':' + k)!
        if (port.carrier && !this.net.outputs.has(port.id)) {
          if (k === 'heat') loss += x
          else output += x
        }
      }
      const command = () => clamp(read('command', 1))
      switch (c.role) {
        case 'Supply': {
          const i = c.currentA * command() * (loads.get(id) ?? 1),
            w = c.voltageV * i
          send('current', i)
          send('voltage', c.voltageV)
          send('electrical', w)
          power += w
          break
        }
        case 'Gear':
        case 'Motor': {
          const input = read('feed'),
            rpm = c.role === 'Gear' ? read('rpm') / c.gearRatio : c.rpm * command()
          const out = rpm ? input * c.efficiency * (c.role === 'Gear' ? 1 : command()) : 0
          send('shaft', out)
          send('speed', rpm)
          send('torque', rpm ? out / convert(rpm, 'RPM', 'rad/s') : 0)
          send('heat', input - out)
          s.angle = (s.angle ?? 0) + ((rpm * Math.PI) / 30) * dt
          break
        }
        case 'Pump': {
          const input = read('feed'),
            rpm = read('rpm'),
            opening = c.valve * command(),
            w =
              rpm && c.rpm && opening
                ? input * c.efficiency * Math.min(1, (rpm / c.rpm) ** 3) * command()
                : 0
          const k = c.resistance / Math.max(0.000001, opening * opening)
          const result = w
            ? root(
                (x) => k * x ** 3 - w,
                Math.max(0.0001, 1.5 * Math.cbrt(w / k)),
                sys.tolerance,
                sys.iterations,
              )
            : { x: 0, error: 0, iterations: 0 }
          error = Math.max(error, result.error)
          iterations += result.iterations
          const q = result.x,
            dp = k * q * q
          send('flow', q)
          send('pressure', dp)
          send('massFlow', mat.density * q)
          send('hydraulic', q * dp)
          send('heat', input - w)
          flow += q
          pressure = Math.max(pressure, dp)
          s.angle = (s.angle ?? 0) + ((rpm * Math.PI) / 30) * dt
          break
        }
        case 'Cylinder': {
          const q = read('flowIn'),
            w = read('feed')
          if (!q && w) throw Error('NO_FLOW')
          send('force', q ? (w * c.areaM2) / q : 0)
          send('velocity', q / c.areaM2)
          send('work', w)
          s.stroke = (s.stroke ?? 0) + (dt * q) / c.areaM2
          break
        }
        case 'Exchanger': {
          const m = read('water'),
            cp = mat.specificHeat,
            Q = Math.min(c.capacityW, heat(m, cp, c.deltaK))
          send('capacity', Q)
          send('outlet', c.inletC + (m ? Q / (cp * m) : 0))
          send('returnFlow', m)
          s.hotW = -Q
          s.coldW = heat(m, cp, s.outlet - c.inletC)
          cooling += Q
          break
        }
        case 'Heater': {
          const i = c.currentA * command(),
            R = c.resistanceOhm * Math.max(0, 1 + c.tempCoeff * ((s.temperature ?? c.inletC) - 20)),
            w = ohmic(i, R)
          power += w
          send('current', i)
          send('heat', w)
          const retained = this.net.outputs.has(id + ':heat') ? 0 : w
          if (retained) {
            loss -= w
            stored += retained
          }
          send(
            'temperature',
            (s.temperature ?? c.inletC) + (dt * retained) / (mat.specificHeat * c.massKg),
          )
          break
        }
        case 'Beam': {
          const w = read('heating', 0),
            temp = read('temperatureIn', c.inletC + c.deltaK)
          s.rise = (s.rise ?? 0) + (w * dt) / (mat.specificHeat * c.massKg)
          stored += w
          send('temperature', temp + s.rise)
          s.delta = expansion(mat.alphaMicro * 1e-6, c.lengthM, s.temperature - c.inletC)
          s.clearance = c.gapMM - s.delta * 1000
          send('length', c.lengthM + s.delta)
          break
        }
        case 'Tank': {
          const start = s.mass ?? c.massKg,
            m = read('inlet'),
            out = Math.min(c.outKgS, start / dt + m)
          send('outlet', out)
          send('mass', Math.max(0, start + (m - out) * dt))
          t.massIn += m * dt
          t.massOut += out * dt
          t.massStored += s.mass - start
          break
        }
        case 'Sensor': {
          if (now + 1e-10 >= (s.next ?? 0)) {
            const value = read('sense')
            if (value < c.min || value > c.max) throw Error('SENSOR_RANGE ' + id)
            this.seed = random(this.seed)
            send('reading', value + c.noise * ((2 * this.seed) / 4294967296 - 1))
            s.next = now + c.periodS
          }
          break
        }
        case 'PID': {
          const plc = new PLC()
          plc.integral = s.integral ?? 0
          plc.derivative = s.derivative ?? 0
          plc.elapsed = s.elapsed ?? 0
          plc.lastError = s.last
          const cfg =
            this.configs.get(id) ??
            control.parse({
              pid: {
                enabled: true,
                setpoint: c.target,
                min: 0,
                max: 1,
                kp: c.kp,
                ki: c.ki,
                kd: c.kd,
                period: Math.max(0.005, c.periodS),
              },
            })
          this.configs.set(id, cfg)
          const result = plc.scan(cfg, { AI0: read('feedback'), AQ0: s.commandOut ?? 0 }, dt)
          s.integral = plc.integral
          s.derivative = plc.derivative
          s.elapsed = plc.elapsed
          if (plc.lastError !== undefined) s.last = plc.lastError
          send('commandOut', result.AQ0)
          break
        }
        case 'Drive': {
          const x = read('command')
          s.request = x
          send(
            'actual',
            (s.actual ?? 0) + (x - (s.actual ?? 0)) * (c.lagS ? 1 - Math.exp(-dt / c.lagS) : 1),
          )
          break
        }
        case 'Asset':
          send('position', o.position[0])
          break
      }
      if (s.temperature !== undefined) peak = Math.max(peak, s.temperature)
    }
    this.previous = new Map(this.bus.data)
    this.time = now
    t.input += power * dt
    t.output += output * dt
    t.loss += loss * dt
    t.stored += stored * dt
    const energyError = balance(t.input, t.output, t.loss, t.stored),
      massError = balance(t.massIn, t.massOut, 0, t.massStored)
    this.metrics = {
      'Input W': power,
      'Output W': output,
      'Loss W': loss,
      'Stored J': t.stored,
      'Input J': t.input,
      'Output J': t.output,
      'Loss J': t.loss,
      'Balance J': energyError,
      'Mass in kg': t.massIn,
      'Mass out kg': t.massOut,
      'Stored Δ kg': t.massStored,
      'Balance kg': massError,
      'Pump L/s': flow * 1000,
      'Cooling W': cooling,
      'Peak °C': peak,
      'Pressure Pa': pressure,
      Iterations: iterations,
      'Residual W': error,
    }
    if (
      Math.abs(energyError) > sys.tolerance * Math.max(1, t.input) ||
      Math.abs(massError) > sys.tolerance * Math.max(1, t.massIn)
    )
      throw Error('CONSERVATION')
    this.current = ''
  }
  snapshot() {
    return structuredClone({
      states: [...this.states],
      values: [...this.bus.data],
      previous: [...this.previous],
      time: this.time,
      seed: this.seed,
      totals: this.totals,
      metrics: this.metrics,
    })
  }
  restore(data: ReturnType<Kernel['snapshot']>) {
    const v = structuredClone(data)
    this.states = new Map(v.states)
    this.bus.data = new Map(v.values)
    this.previous = new Map(v.previous)
    this.time = v.time
    this.seed = v.seed
    this.totals = v.totals
    this.metrics = v.metrics
  }
}
