import type { Project } from '../project/model'
import type { Runtime } from '../simulation/Runtime'
import { Kernel } from './coupling'
import { Scheduler } from './scheduler'
import { applySignals, read } from './adapters'
import { ports } from './graph'
import type { Part } from '../../modules/fluid/design'
type Row = Record<string, number>
export type Frame = { time: number; row: Row; signals: Row; poses: Record<string, number[]> }
type Event = { id: number; time: number; type: string; source: string; severity: string; detail: string }
type Status =
  'Created' | 'Initializing' | 'Ready' | 'Running' | 'Paused' | 'Stopped' | 'Completed' | 'Error'
export class Session {
  status: Status = 'Created'
  scheduler = new Scheduler()
  kernel: Kernel
  events: Event[] = []
  frames: Frame[] = []
  recording = false
  nextRecord = 0
  sequence = 0
  checkpoints: ReturnType<Session['capture']>[] = []
  nextAuto = 0
  metrics: Row = {}
  robotKW = 0
  pumpKW = 0
  previousWh = 0
  tripped = false
  warning = ''
  failed = ''
  faultId = ''
  wall = 0
  replay = -1
  lastEvent = new Map<string, string>()
  design: Project
  stepSize = 0
  frozen = false
  constructor(
    public p: Project,
    public rt: Runtime,
  ) {
    this.status = 'Initializing'
    this.kernel = new Kernel(p)
    this.design = p
    this.nextAuto = p.system.autoS
    this.setup()
    this.status = 'Ready'
    this.checkpoint('Initial')
  }
  log(type: string, source = 'System', detail = '', severity = 'Info') {
    this.events.push({ id: ++this.sequence, time: this.scheduler.time, type, source, detail, severity })
    if (this.events.length > 500) this.events.shift()
  }
  edge(name: string, s: string, source: string, severity = 'Info') {
    const key = source + ':' + name
    if (this.lastEvent.get(key) !== s) {
      this.lastEvent.set(key, s)
      this.log(name, source, s, severity)
    }
  }
  change(status: Status) {
    if (status === this.status) return
    this.status = status
    this.log(status)
  }
  setup() {
    const r = this.rt,
      p = this.p,
      s = this.scheduler,
      ops = ['Operations', 'Long-term'].includes(p.system.mode)
    let prior = ''
    const add = (id: string, period: number, step: (dt: number) => void, always = false) => {
      s.register({
        id,
        period,
        after: prior ? [prior] : [],
        step: (dt) => {
          if (always || !this.frozen) step(dt)
        },
      })
      prior = id
    }
    const any = (key: keyof Project['objects'][number]) => p.objects.some((o) => o[key])
    const connected = p.system.links.filter((x) => !this.kernel.net.items.get(x.from)?.coupled)
    const fluid = any('line'),
      building = any('building'),
      energy = any('power'),
      robots = any('robot'),
      ground = any('transit'),
      air = any('air')
    const mode = p.system.mode
    add(
      'Safety',
      0,
      (dt) => {
        r.safety.step(p, dt, r)
        this.frozen = r.safety.latched
        this.edge('Interlock', this.frozen ? 'Stop' : 'Clear', 'Safety', this.frozen ? 'Alarm' : 'Info')
        this.design = applySignals(p, this.kernel)
        if (this.tripped) this.design = { ...this.design, factory: { ...p.factory, emergency: true } }
      },
      true,
    )
    add(
      'Electrical',
      0,
      (dt) => {
        const d = this.design
        this.design = r.electrical.run(
          this.frozen ? { ...d, control: { ...d.control, emergency: true } } : d,
          dt,
          r,
        )
        if (r.electrical.error) throw Error(r.electrical.error)
      },
      true,
    )
    if (p.world.enabled && p.objects.some((o) => o.physics.enabled))
      add('Rapier', mode === 'Engineering' ? 1 / 120 : 0, (dt) => {
        if (!this.design.factory.emergency) r.physics?.step(dt, p.world.debug.includes('Contacts'))
      })
    add('Mechanical', 0, (dt) => {
      if (!this.design.factory.emergency) r.motion.step(this.design.objects, dt)
    })
    add('Industrial', 0, (dt) => {
      const before = r.factory.output
      r.factory.step(this.design, dt, r.motion)
      if (r.factory.output !== before) this.log('Product', 'Industrial', String(r.factory.output))
    })
    if (fluid)
      add('Fluid', ops ? 0.1 : 0.05, (dt) => {
        r.fluid.step(this.design, dt, r.motion, r.physics)
        if (r.fluid.error) throw Error(r.fluid.error)
        this.pumpKW = p.objects
          .filter((o) => o.line && o.equipment.motor)
          .reduce((n, x) => n + (r.fluid.values(x as Part)['Input W ≈'] ?? 0) / 1000, 0)
      })
    if (robots)
      add('Robotics', 0, (dt) => {
        r.robot.step(this.design, dt, r)
        let wh = 0
        for (const [id, x] of r.robot.states) {
          wh += x.energy
          this.edge(
            'Robot',
            x.fault || (x.done ? 'Complete' : x.started ? 'Working' : 'Idle'),
            id,
            x.fault ? 'Alarm' : 'Info',
          )
        }
        this.robotKW = (Math.max(0, wh - this.previousWh) * 3.6) / dt
        this.previousWh = wh
      })
    if (building) add('Thermal', ops ? 1 : 0.25, (dt) => r.building.solve(this.design, dt, r))
    if (ground) add('Transportation', 0, (dt) => r.transport.step(this.design, dt, r))
    if (air) add('Aviation', 0, (dt) => r.aviation.step(this.design, dt, r))
    if (energy)
      add('Energy', 0, (dt) => {
        r.energy.step(this.design, dt, r)
        if (r.energy.summary['Residual kW'] !== undefined && r.energy.warnings.has('Balance failure'))
          throw Error('Grid balance')
        this.warning = [...r.energy.warnings].join(' · ')
        this.edge('Dispatch', this.warning || 'Balanced', 'Energy', this.warning ? 'Warning' : 'Info')
        if (
          (r.energy.supply.Factory ?? Infinity) + 1e-6 < (r.energy.inputs.Factory ?? 0) &&
          !this.tripped
        ) {
          this.tripped = true
          this.log('Supply trip', 'Industrial', 'Stop to reset', 'Alarm')
        }
      })
    add('Coupling', 0, (dt) => {
      const k = this.kernel
      for (const e of connected) {
        const o = k.net.items.get(e.from)!,
          v = read(r, o)[e.out]
        if (v === undefined) {
          if (!k.bus.data.has(o.id + ':' + e.out) && s.time <= 1) {
            this.edge('Await sample', e.out, o.id)
            return
          }
          throw Error('MISSING_SENSOR ' + o.id + ' ' + e.out)
        }
        k.emit(o, e.out, v, s.time)
      }
      k.step(dt)
      for (const o of k.net.sorted)
        if (o.coupled?.role === 'Drive')
          this.edge('Command', String(k.states.get(o.id)?.actual.toFixed(3)), o.id)
    })
  }
  advance(dt: number) {
    if (this.failed || this.status === 'Completed') return false
    try {
      this.stepSize = dt
      this.scheduler.advance(dt)
      if (this.scheduler.time >= this.nextRecord - 1e-9) {
        this.nextRecord = this.scheduler.time + 0.1
        this.sample()
        if (this.recording) this.record()
      }
      if (this.p.system.autoS && this.scheduler.time >= this.nextAuto) {
        this.checkpoint('Auto')
        this.nextAuto += this.p.system.autoS
      }
      if (this.p.system.stopS && this.scheduler.time + 1e-9 >= this.p.system.stopS)
        this.change('Completed')
      return true
    } catch (err) {
      this.failed = this.scheduler.failed + ' · ' + String(err)
      this.faultId = this.scheduler.failed === 'Coupling' ? this.kernel.current : ''
      this.status = 'Error'
      this.log('Failed', this.scheduler.failed, this.failed, 'Error')
      return false
    }
  }
  sample() {
    const r = this.rt,
      robots = [...r.robot.states.values()],
      cars = [...r.transport.states.values()],
      flights = [...r.aviation.states.values()]
    this.metrics = {
      Time: this.scheduler.time,
      ...this.kernel.metrics,
      ...r.energy.summary,
      ...r.building.summary,
      'Production count': r.factory.output,
      'Production kWh': r.factory.energy,
      'Robot kW': this.robotKW,
      'Robot utilization %':
        (100 * robots.reduce((n, x) => n + x.time / (x.time + x.idle || 1), 0)) / (robots.length || 1),
      'Pump draw kW': this.pumpKW,
      'Vehicle distance m': cars.reduce((n, x) => n + x.d.travel, 0),
      'Vehicle grid kW': r.transport.grid,
      'Passenger trips': r.transport.jobs.filter((j) => j.status === 'Done').length,
      'Vehicle wait s': cars.reduce((n, x) => n + x.wait, 0),
      'Flight charge kW': r.aviation.grid,
      'Flights completed': flights.filter((x) => x.done).length,
      'Air passengers': flights.reduce((n, x) => n + (x.done ? x.c.people : 0), 0),
      'Aircraft delay s': flights.reduce((n, x) => n + x.wait, 0),
      Interlock: +this.frozen,
      'Factory trip': +this.tripped,
    }
    for (const v of r.building.values.values())
      if (v['Indoor °C'] !== undefined) this.metrics['Indoor °C'] = v['Indoor °C']
    for (const [id, v] of this.kernel.bus.data)
      this.metrics[id.slice(0, 5) + ' ' + id.split(':')[1] + ' ' + v.unit] = v.value
  }
  readings(id: string) {
    const o = this.kernel.net.items.get(id)
    if (!o) return {}
    if (!o.coupled) return read(this.rt, o)
    return Object.fromEntries(ports(o).map((v) => [v.name, this.kernel.bus.data.get(v.id)?.value]))
  }
  record() {
    const id = this.p.system.record,
      signals: Row = {},
      poses: Frame['poses'] = {}
    for (const [key, v] of this.kernel.bus.data) if (!id || v.source === id) signals[key] = v.value
    for (const [key, n] of this.rt.nodes)
      if (!id || key === id)
        poses[key] = [...n.position.toArray(), ...n.quaternion.toArray(), ...n.scale.toArray()]
    const series = this.p.system.series
    this.frames.push({
      time: this.scheduler.time,
      row: series ? { Time: this.scheduler.time, [series]: this.metrics[series] } : this.metrics,
      signals,
      poses,
    })
    const cap = Math.min(
      this.p.system.limit,
      Math.max(10, Math.floor(50000 / Math.max(1, Object.keys(poses).length))),
    )
    if (this.frames.length > cap) this.frames.shift()
  }
  capture(label: string) {
    return {
      label,
      clock: this.scheduler.time,
      kernel: this.kernel.snapshot(),
      stats: structuredClone([...this.scheduler.stats]),
      events: structuredClone(this.events),
      metrics: { ...this.metrics },
      sequence: this.sequence,
      nextRecord: this.nextRecord,
    }
  }
  checkpoint(label: string) {
    this.checkpoints.push(this.capture(label))
    if (this.checkpoints.length > 12) this.checkpoints.splice(1, 1)
  }
  get resumable() {
    return (
      this.p.objects.every((o) => o.coupled && !o.physics.enabled) &&
      !this.p.control.program.length &&
      !this.p.control.pid.enabled
    )
  }
  restore(i: number) {
    if (!this.resumable) throw Error('Native solvers · replay only')
    const v = this.checkpoints[i]
    this.kernel.restore(v.kernel)
    this.scheduler.stats = new Map(structuredClone(v.stats))
    this.scheduler.time = this.rt.clock = v.clock
    this.rt.acc = 0
    this.rt.sampleTime = -1
    this.metrics = { ...v.metrics }
    this.events = structuredClone(v.events)
    this.sequence = v.sequence
    this.nextRecord = v.nextRecord
    this.nextAuto = v.clock + this.p.system.autoS
    this.failed = this.faultId = this.scheduler.failed = ''
    this.lastEvent.clear()
    this.status = 'Paused'
    this.frames = this.frames.filter((x) => x.time <= v.clock)
    this.replay = -1
    this.log('Restore')
  }
}
