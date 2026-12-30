import type { Item, Project } from '../../core/project/model'
import type { Runtime } from '../../core/simulation/Runtime'
import type { Sample } from '../../core/physics/Physics'
import { isPart } from '../fluid/design'
import { measurement } from '../fluid/engine'
import { circuit, component, type Result, type Component } from './circuit'
import { PLC, address, input, type Memory } from './plc'
import { synchronous, kWh } from './calculations'
import { has, protection, relays, sources, type Control } from './catalog'
export function signal(
  sensor: Control['sensors'][number],
  o: Item,
  r: Runtime,
  result?: Result,
  coils = new Set<string>(),
) {
  const id = o.id,
    station = r.factory.machines.get(id),
    part = r.factory.items.find((x) => x.node === id),
    v = isPart(o) ? r.fluid.values(o) : {},
    el = result?.readings.get(id)
  const arm = r.robot?.states.get(id)
  switch (sensor.type) {
    case 'Vehicle queue':
      return r.transport.queues.get(id) ?? 0
    case 'Vehicle SOC':
      return r.transport.sample(id)['SOC %'] ?? 0
    case 'Road volume':
      return r.transport.counts.get(id) ?? 0
    case 'Zone temperature':
      return r.building?.values.get(id)?.['Indoor °C'] ?? o.building?.initial ?? 0
    case 'Zone humidity':
      return r.building?.values.get(id)?.['RH %'] ?? o.building?.rh ?? 0
    case 'Zone CO2':
      return r.building?.values.get(id)?.['CO₂ ppm'] ?? 420
    case 'Zone power':
      return r.building?.values.get(id)?.['Zone kW'] ?? 0
    case 'Robot Ready':
      return +(!arm?.fault && !arm?.started)
    case 'Robot Busy':
      return +(!!arm?.started && !arm.done && !arm.fault)
    case 'Robot Complete':
      return +!!arm?.done
    case 'Robot Fault':
      return +!!arm?.fault
    case 'Gripper Open':
      return +!arm?.closed
    case 'Gripper Closed':
      return +!!arm?.closed
    case 'Product Detected':
      return +!!arm?.detected
    case 'Target Reached':
      return +(!!arm?.started && !arm.plan && !arm.route.length && !arm.fault)
    case 'Robot Progress':
      return arm ? Math.min(100, (100 * arm.vm.pc) / arm.vm.code.lines.length) : 0
    case 'Robot Output':
      return r.robot.bus[sensor.tag] ?? 0
    case 'Switch':
      return +!!o.electric?.switch
    case 'Coil':
      return +coils.has(id)
    case 'Current':
      return Math.abs(el?.i ?? 0)
    case 'Voltage':
      return el?.v ?? 0
    case 'Temperature':
      return (
        v['Temperature °C'] ??
        r.factory.sample(r.project, id)[
          'Temperature °C ≈' as keyof ReturnType<typeof r.factory.sample>
        ] ??
        o.equipment.temperature
      )
    case 'Speed':
      return r.motion.state.get(id)?.rpm ?? station?.speed ?? 0
    case 'Photoelectric':
    case 'Proximity':
      return +(!!part && part.progress >= 0.15 && part.progress <= 1)
    case 'Limit':
      return +(!!part && part.progress >= 0.75)
    case 'Weight':
      return part?.weight ?? 0
    case 'Count':
      return station?.count ?? 0
    case 'Level':
      return v['Level m'] ?? (station?.volume ?? 0) / o.equipment.capacity
    case 'Pressure':
      return v['Inlet kPa'] ?? station?.pressure ?? 0
    case 'Flow':
      return v['Flow L/s'] ?? station?.flow ?? 0
    case 'Stroke':
      return v['Stroke m'] ?? 0
    case 'Position':
      return r.physics?.bodies.get(id)?.translation().x ?? o.position[0]
    case 'Vibration':
      return station?.fault ? 8 : Math.abs(station?.rpm ?? 0) * 0.001
    case 'Fluid sensor': {
      const s = o.line?.sensors.find((x) => x.id === sensor.tag)
      return s ? (measurement(s, v)?.value ?? 0) : 0
    }
  }
}
export class Automation {
  temperature = new Map<string, number>()
  motorStatus = new Map<string, string>()
  motorData = new Map<string, Sample>()
  plc = new PLC()
  coils = new Set<string>()
  delays = new Map<string, number>()
  trips = new Set<string>()
  result?: Result
  error = ''
  alarms: string[] = []
  stopLatch = false
  emergency = false
  energy = 0
  charge = 0
  acc = 0
  scanOnce = false
  resetRequested = false
  last?: Project
  effective?: Project
  cache?: Item[]
  snapshot?: Item[]
  components: Component[] = []
  changed = true
  signalTimes = new Map<string, number>()
  readings: Memory = {}
  time = 0
  reset() {
    this.resetRequested = true
  }
  single() {
    this.scanOnce = true
  }
  run(p: Project, dt: number, r: Runtime) {
    const c = p.control
    if (this.snapshot !== p.objects) {
      this.snapshot = p.objects
      this.components = p.objects.filter(component)
      this.changed = true
    }
    if (
      !this.components.length &&
      !c.program.length &&
      !c.actuators.length &&
      !c.sensors.length &&
      !c.pid.enabled &&
      !c.widgets.length
    )
      return p
    const emergency =
      c.emergency || this.components.some((o) => o.kind === 'Emergency Stop Switch' && o.electric.switch)
    if (emergency) this.stopLatch = true
    if (emergency !== this.emergency) this.changed = true
    this.emergency = emergency
    if (this.resetRequested && !emergency) {
      this.resetRequested = false
      this.stopLatch = false
      this.trips.clear()
      this.coils.clear()
      this.delays.clear()
      this.plc = new PLC()
      this.changed = true
      this.error = ''
      this.charge = 0
      this.acc = 0
    }
    if (emergency) this.resetRequested = false
    this.time += dt
    this.acc += dt
    const enabled = c.running || this.scanOnce
    if (!enabled || this.stopLatch) this.plc.stop()
    try {
      if (this.last?.control !== c) this.changed = true
      if (this.changed) {
        this.result = undefined
        this.result = circuit(
          this.components,
          this.stopLatch ? { ...c, isolated: true } : c,
          this.coils,
          this.trips,
        )
        if (!this.stopLatch) this.error = ''
        this.changed = false
      }
      const result = this.result
      if (!result) throw Error('Solver failure')
      for (const o of this.components) {
        const v = result.readings.get(o.id),
          e = o.electric
        if (!v) continue
        if (
          has(protection, o.kind) &&
          !this.trips.has(o.id) &&
          (o.kind === 'Earth Leakage Circuit Breaker' ? e.leak > e.trip : Math.abs(v.i) > e.trip)
        ) {
          this.trips.add(o.id)
          this.stopLatch = true
          this.changed = true
        }
        if (o.kind === 'Battery') {
          this.charge += (Math.max(0, -v.i) * dt) / 3600
          if (this.charge >= e.capacity) {
            this.stopLatch = true
            this.trips.add(o.id)
            this.changed = true
          }
        }
        if (has(relays, o.kind)) {
          const desired = v.active && !this.stopLatch
          let t = this.delays.get(o.id) ?? 0
          if (desired === this.coils.has(o.id)) t = 0
          else if ((t += dt) + 1e-10 >= (desired ? e.delay : e.release)) {
            if (desired) this.coils.add(o.id)
            else this.coils.delete(o.id)
            this.changed = true
            t = 0
          }
          this.delays.set(o.id, t)
        }
      }
      if (this.stopLatch || c.isolated) {
        this.coils.clear()
        this.plc.stop()
      }
      if (this.stopLatch && this.result?.current) this.changed = true
      if (!this.stopLatch) this.energy += kWh(result.total, dt)
      if (this.scanOnce) this.acc = c.period
      while (this.acc + 1e-10 >= c.period) {
        this.acc -= c.period
        if (!enabled || this.stopLatch || c.isolated) continue
        const inputs = { ...c.inputs }
        this.alarms = []
        for (const s of c.sensors) {
          if (!input.test(s.address)) throw Error('Input address · ' + s.address)
          const src = p.objects.find((x) => x.id === s.source)
          if (!src) throw Error('Missing sensor source')
          const raw =
            (s.type === 'Temperature' && this.temperature.has(src.id)
              ? this.temperature.get(src.id)!
              : signal(s, src, r, result, this.coils)) *
            (1 + s.bias / 100)
          const hit = raw >= s.low && raw <= s.high,
            t = hit ? (this.signalTimes.get(s.id) ?? 0) + c.period : 0
          this.signalTimes.set(s.id, t)
          if (raw >= s.alarm) this.alarms.push(src.name + ' ' + s.address)
          inputs[s.address] = s.address.startsWith('AI') ? raw : +(hit && t >= s.delay)
          this.readings[s.address] = raw
        }
        this.plc.scan(c, inputs)
        this.error = ''
      }
      this.scanOnce = false
    } catch (err) {
      this.error = (err as Error).message
      this.stopLatch = true
      this.plc.stop()
      this.changed = true
      this.acc = 0
      this.scanOnce = false
    }
    this.last = p
    if (c.actuators.some((b) => !address.test(b.address))) {
      this.error = 'Invalid actuator address'
      this.stopLatch = true
      this.plc.stop()
    }
    const safe = this.stopLatch || c.isolated || p.factory.emergency
    const m = this.plc.memory
    const updates = new Map<string, Item>()
    for (const o of p.objects) {
      const binds = c.actuators.filter((a) => a.target === o.id),
        isMotor = o.kind === 'Electric Motor'
      if (!binds.length && !isMotor && !safe) continue
      const d = { ...o.drive },
        e = { ...o.equipment },
        l = o.line ? { ...o.line } : undefined,
        v = o.electric
      let position = o.position
      if (isMotor && v) {
        const voltage = this.result?.readings.get(o.id)
        d.running = o.drive.running && !!voltage?.active
        d.rpm =
          v.motor === 'DC'
            ? (o.drive.rpm * Math.abs(voltage?.v ?? 0)) / Math.max(0.01, v.voltage)
            : synchronous(v.hz, v.poles) * (v.motor.includes('induction') ? 1 - v.slip : 1)
      }
      for (const a of binds) {
        if (!address.test(a.address)) {
          this.error = 'Address · ' + a.address
          this.stopLatch = true
          continue
        }
        const x = safe || (!enabled && !this.scanOnce) ? 0 : (m[a.address] ?? 0) * a.scale
        switch (a.action) {
          case 'Enable':
            d.running = !!x && (!isMotor || d.running)
            e.enabled = !!x
            break
          case 'Reverse':
            d.reverse = e.reverse = !!x
            break
          case 'RPM':
            d.rpm = e.rpm = Math.abs(x)
            break
          case 'Frequency':
            d.rpm = synchronous(Math.abs(x), v?.poles ?? 4) * (1 - (v?.slip ?? 0.03))
            break
          case 'Valve %':
            if (l) l.opening = Math.max(0, Math.min(100, x))
            else e.valve = !!x
            break
          case 'Direction':
            if (l) l.direction = safe ? 'Hold' : x ? 'Extend' : 'Retract'
            break
          case 'Inlet':
            e.inlet = Math.max(0, x)
            break
          case 'Heat': {
            const old = this.temperature.get(o.id) ?? o.equipment.temperature
            e.temperature = old + (Math.max(0, x) - old) * Math.min(1, dt / 5)
            this.temperature.set(o.id, e.temperature)
            break
          }
          case 'Sort':
            e.branch = x ? o.equipment.branch : ''
            break
          case 'Position':
            position = [x, o.position[1], o.position[2]]
            break
          case 'Lamp':
            e.enabled = !!x
            break
          case 'Force X':
            r.physics?.bodies.get(o.id)?.applyImpulse({ x: x * dt, y: 0, z: 0 }, true)
            break
        }
      }
      if (safe || this.stopLatch || d.load > 150 || (!enabled && binds.length)) {
        d.running = false
        e.enabled = false
        d.rpm = 0
        if (l && o.kind.includes('Valve')) {
          l.direction = 'Hold'
          l.opening = 0
        }
        const state = r.motion.state.get(o.id)
        if (state) state.rpm = 0
      }
      if (isMotor && v) {
        const state = r.motion.state.get(o.id),
          rpm = state?.rpm ?? 0,
          W = (((Math.abs(rpm) * Math.PI) / 30) * d.torque * d.load) / 100 / v.efficiency
        const hz = binds.find((a) => a.action === 'Frequency')
        this.motorData.set(o.id, {
          'Motor RPM': rpm,
          'Drive Hz': hz ? Math.abs((m[hz.address] ?? 0) * hz.scale) : v.hz,
          'Motor load %': d.load,
          'Shaft W ≈': W * v.efficiency,
          'Drive input W ≈': W,
          'Drive A ≈': v.voltage ? W / v.voltage : 0,
        })
        this.motorStatus.set(
          o.id,
          safe || d.load > 150
            ? 'FAULT'
            : d.load > 100
              ? 'OVERLOAD'
              : !d.running && !rpm
                ? 'STOPPED'
                : rpm * (d.reverse ? -1 : 1) < 0
                  ? 'REVERSING'
                  : Math.abs(rpm) < d.rpm * 0.999
                    ? 'STARTING'
                    : 'RUNNING',
        )
      }
      const item = { ...o, position, drive: d, equipment: e, line: l }
      updates.set(o.id, item)
    }
    // Keep object references stable between PLC changes so other engines can cache topology.
    const next = p.objects.map((o, i) => {
      const item = updates.get(o.id),
        old = this.cache?.[i]
      if (!item) return o
      return old && old.id === item.id && JSON.stringify(old) === JSON.stringify(item) ? old : item
    })
    if (!this.cache || this.cache.length !== next.length || next.some((o, i) => o !== this.cache![i]))
      this.cache = next
    this.effective = { ...p, objects: this.cache }
    return this.effective
  }
  sample(id: string): Sample {
    if (!this.last) return {}
    const c = this.last.control,
      m = this.plc.memory,
      r = this.result
    const source = this.components.find((o) => has(sources, o.kind)),
      v = r?.readings.get(id)
    const out: Sample = { 'PLC ms': this.plc.ms, Scans: this.plc.scans, Trip: +this.stopLatch, ...m }
    if (r && source && !this.error) {
      const voltage = Math.abs(v?.v ?? r.voltage),
        current = Math.abs(v?.i ?? r.current)
      Object.assign(out, {
        'Voltage V': voltage,
        'Current A': current,
        'Active W': Math.abs(v?.w ?? r.total),
        'Total W': r.total,
        'Apparent VA': voltage * current,
        'Reactive var': 0,
        'Power factor': current ? 1 : 0,
        'Frequency Hz': source.electric.wave === 'DC' ? 0 : source.electric.hz,
        'Electrical kWh': this.energy,
      })
      if (r.equivalent) out['Equivalent Ω'] = r.equivalent
    }
    Object.assign(out, this.motorData.get(id))
    if (c.pid.enabled) {
      out.SP = c.pid.setpoint
      out.PV = m[c.pid.input] ?? 0
      out.Error = out.SP - out.PV
      out.Output = m[c.pid.output] ?? 0
    }
    return out
  }
}
