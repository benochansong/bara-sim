import { Vector3 } from 'three'
import { make, type Item, type Project } from '../../core/project/model'
import { conveyors, equipment, tanks, products, layout } from './catalog'
import { includes } from '../mechanical/catalog'
import type { Motion } from '../mechanical/Motion'
import { path } from './models'
export type Product = {
  id: number
  type: string
  size: number
  weight: number
  metal: boolean
  node: string
  elapsed: number
  progress: number
  age: number
  sorted?: boolean
  status: string
  position: Vector3
}
function initial(o: Item) {
  return {
    up: 0,
    down: 0,
    distance: 0,
    angle: 0,
    volume: Math.min(o.equipment.initial, o.equipment.capacity),
    flow: 0,
    pressure: 0,
    speed: 0,
    active: false,
    fault: false,
    count: 0,
    detected: false,
    feed: 0,
    rpm: 0,
  }
}
export type Machine = ReturnType<typeof initial>
export function sense(o: Item, p: Product) {
  const e = o.equipment
  switch (e.sensor) {
    case 'Weight':
      return p.weight >= e.threshold
    case 'Photoelectric':
      return p.size >= e.threshold
    case 'Proximity':
      return true
    case 'Metal Detection':
      return p.metal
  }
}
export function effectiveness(
  total: number,
  reject: number,
  time: number,
  uptime: number,
  ideal: number,
) {
  const A = time ? uptime / time : 0,
    P = uptime ? Math.min(1, (ideal * total) / uptime) : 0,
    Q = total ? (total - reject) / total : 0
  return {
    'Availability %': 100 * A,
    'Performance %': 100 * P,
    'Quality %': 100 * Q,
    'OEE %': 100 * A * P * Q,
  }
}
export class Factory {
  machines = new Map<string, Machine>()
  items: Product[] = []
  serial = 0
  output = 0
  defects = 0
  sorted = 0
  rejected = 0
  correct = 0
  energy = 0
  time = 0
  uptime = 0
  index = new Map<string, Item>()
  previous?: Item[]
  step(project: Project, dt: number, motion: Motion) {
    const f = project.factory
    if (this.previous !== project.objects) {
      this.previous = project.objects
      this.index = new Map(
        project.objects
          .filter(
            (o) => !o.electric && !o.line && includes(equipment, o.kind) && !includes(layout, o.kind),
          )
          .map((o) => [o.id, o]),
      )
      for (const [id, o] of this.index) if (!this.machines.has(id)) this.machines.set(id, initial(o))
      for (const id of this.machines.keys()) if (!this.index.has(id)) this.machines.delete(id)
      this.items = this.items.filter((p) => this.index.has(p.node))
    }
    if (!this.index.size) return
    this.time += dt
    let line = true
    for (const [id, o] of this.index) {
      const e = o.equipment,
        s = this.machines.get(id)!,
        motor = motion.state.get(e.motor),
        driver = this.index.get(e.motor)
      s.fault = e.fault || (e.failureAt > 0 && this.time >= e.failureAt)
      s.active =
        !s.fault &&
        !e.service &&
        e.enabled &&
        !f.emergency &&
        (!e.motor ||
          (!!motor &&
            !!motor.rpm &&
            (!driver ||
              (driver.equipment.enabled &&
                !driver.equipment.fault &&
                !driver.equipment.service &&
                (!driver.equipment.failureAt || this.time < driver.equipment.failureAt)))))
      s.rpm = s.active
        ? (motor?.rpm ?? (o.kind === 'Industrial Motor' ? motion.state.get(id)?.rpm : e.rpm) ?? 0)
        : 0
      s.speed = s.active
        ? e.speed *
          (e.reverse ? -1 : 1) *
          (e.motor ? s.rpm / Math.max(1, driver?.drive.rated ?? 1450) : 1)
        : 0
      if (includes(conveyors, o.kind) && !s.speed) s.active = false
      s.detected = false
      s.flow = 0
      if (s.active) {
        s.up += dt
        this.energy += (e.power * dt) / 3600
        s.angle +=
          dt *
          (o.kind === 'Hydraulic Press' || o.kind === 'Packaging Machine'
            ? (2 * Math.PI) / e.cycle
            : (s.rpm * Math.PI) / 30)
        s.distance += s.speed * dt
      } else {
        s.down += dt
        line = false
      }
      if (includes(tanks, o.kind)) {
        const rate = s.active ? (e.valve ? e.inlet : 0) - (e.discharge ? e.outlet : 0) : 0
        s.volume = Math.min(e.capacity, Math.max(0, s.volume + dt * rate))
        s.flow = rate
        s.pressure = 101.325 + 9.81 * ((3 * e.height * s.volume) / e.capacity)
      }
      if (o.kind === 'Industrial Pump' || o.kind === 'Compressor') {
        const q = Math.abs(s.rpm) / 1450
        s.pressure = e.pressure * q * q
        s.flow = e.flow * q
      }
    }
    if (line) this.uptime += dt
    for (const [id, o] of this.index) {
      const e = o.equipment,
        s = this.machines.get(id)!
      if (o.kind === 'Industrial Pump' && s.active) {
        const from = this.machines.get(e.source),
          to = this.machines.get(e.destination),
          target = this.index.get(e.destination)
        const amount = Math.min(
          s.flow * dt,
          from ? from.volume : Infinity,
          to && target ? Math.max(0, target.equipment.capacity - to.volume) : Infinity,
        )
        if (from) {
          from.volume -= amount
          from.flow -= amount / dt
        }
        if (to) {
          to.volume += amount
          to.flow += amount / dt
        }
        s.flow = amount / dt
      }
      if (!e.feed || !s.active || !f.auto) continue
      s.feed += dt
      if (
        s.feed >= f.interval &&
        this.items.length < 1000 &&
        !this.items.some((x) => x.node === id && x.progress < 0.25)
      ) {
        s.feed = 0
        const i = ++this.serial,
          type = f.mixed ? products[(i - 1) % products.length] : f.type
        this.items.push({
          id: i,
          type,
          size: f.size * (f.mixed && i % 2 ? 1.5 : 1),
          weight: f.weight * (f.mixed && i % 2 ? 2 : 1),
          metal: type === 'Metal Part' || type === 'Cylinder',
          node: id,
          elapsed: 0,
          progress: 0,
          age: 0,
          status: 'Input',
          position: new Vector3(),
        })
      }
    }
    for (const [id, o] of this.index)
      if (includes(tanks, o.kind)) {
        const s = this.machines.get(id)!
        s.pressure = 101.325 + (9.81 * 3 * o.equipment.height * s.volume) / o.equipment.capacity
      }
    const occupied = new Map<string, number>()
    for (const p of this.items) occupied.set(p.node, Math.min(p.progress, occupied.get(p.node) ?? 1))
    const ahead = new Map<string, number>()
    this.items = this.items.filter((p) => {
      const o = this.index.get(p.node)!,
        e = o.equipment,
        s = this.machines.get(p.node)!,
        belt = includes(conveyors, o.kind)
      p.age += dt
      if (s.active) {
        p.elapsed += dt
        p.status = 'Processing'
        const progress = belt
          ? p.progress +
            (Math.abs(s.speed) * dt) /
              (e.length * o.scale[0] * (o.kind === 'Inclined Conveyor' ? Math.hypot(1, 0.25) : 1))
          : p.elapsed / e.cycle
        p.progress = Math.min(1, progress, ahead.get(p.node) ?? 1)
        if (o.kind === 'Sorting Machine' && p.progress >= 0.5) {
          s.detected = true
          if (p.sorted === undefined) {
            p.sorted = sense(o, p)
            this.sorted++
            if (p.sorted) this.rejected++
          }
        }
      } else p.status = 'Stopped'
      ahead.set(p.node, Math.max(0, p.progress - (p.size + 0.05) / e.length))
      if (p.progress < 1 || !s.active) return true
      const next = o.kind === 'Sorting Machine' && p.sorted && e.branch ? e.branch : e.next
      if (
        next &&
        (!this.machines.get(next)?.active ||
          (occupied.get(next) ?? 2) < (includes(conveyors, this.index.get(next)!.kind) ? 0.25 : 1.01))
      ) {
        p.status = 'Waiting'
        return true
      }
      s.count++
      if (o.kind === 'Packaging Machine') p.type = 'Finished Product'
      if (o.kind === 'Sorting Machine' && next === (sense(o, p) && e.branch ? e.branch : e.next))
        this.correct++
      if (!next) {
        this.output++
        if (f.defectEvery && this.output % f.defectEvery === 0) this.defects++
        return false
      }
      p.node = next
      p.progress = 0
      p.elapsed = 0
      p.sorted = undefined
      occupied.set(next, 0)
      return true
    })
    for (const p of this.items) {
      const o = this.index.get(p.node)!,
        s = this.machines.get(p.node)!
      p.position = includes(conveyors, o.kind)
        ? path(o, s.speed < 0 ? 1 - p.progress : p.progress)
        : new Vector3(1.4 * (p.progress - 0.5), o.equipment.height + 0.04, 0)
      p.position.y += p.size / 2
    }
  }
  sample(project: Project, id: string) {
    if (!this.index.size) return {}
    const s = this.machines.get(id),
      o = this.index.get(id),
      f = project.factory
    const stats = {
      Production: this.output,
      'Rate /h': (this.output * 3600) / this.time,
      'In process': this.items.length,
      'Operating s': this.uptime,
      'Downtime s': this.time - this.uptime,
      'Energy kWh': this.energy,
      Defects: this.defects,
      Sorted: this.sorted,
      'Branch matches': this.rejected,
      'Routing %': this.sorted ? (100 * this.correct) / this.sorted : 0,
      ...effectiveness(this.output, this.defects, this.time, this.uptime, f.ideal),
    }
    if (!o || !s) return stats
    const e = o.equipment,
      heat = (s.up / (s.up + 60)) * e.power * 4
    return {
      ...stats,
      'Utilization %': (100 * s.up) / this.time,
      Hours: e.hours + s.up / 3600,
      'Temperature °C ≈': e.temperature + heat,
      'Vibration mm/s ≈': s.fault ? 8 : (Math.abs(s.rpm) / 1450) * 2,
      ...(includes(conveyors, o.kind) ? { 'Belt m/s': s.speed } : {}),
      ...(includes(tanks, o.kind) || o.kind === 'Industrial Pump' || o.kind === 'Compressor'
        ? { 'Flow L/s': s.flow, 'Pressure kPa': s.pressure }
        : {}),
      ...(includes(tanks, o.kind)
        ? { 'Tank L': s.volume, 'Level %': (s.volume / e.capacity) * 100 }
        : {}),
      ...(['Industrial Pump', 'Compressor', 'Industrial Fan', 'Industrial Motor'].includes(o.kind)
        ? { 'Equipment RPM': s.rpm }
        : {}),
      'Equipment count': s.count,
      Alarm: +s.fault,
      ...(o.kind === 'Sorting Machine' ? { Sensor: +s.detected } : {}),
    }
  }
}
export function factoryLab(i: number) {
  const line = (
    [
      'Automatic Feeder',
      'Belt Conveyor',
      'Roller Conveyor',
      'Hydraulic Press',
      'Sorting Machine',
      'Packaging Machine',
      'Industrial Container',
    ] as const
  ).map((k, j) => make(k, [[-6, -3.75, -0.75, 1.5, 3, 4.5, 6][j], 0, 0]))
  line.forEach((x, j) => {
    x.equipment.next = line[j + 1]?.id ?? ''
    x.equipment.cycle = j === 3 && i === 1 ? 3 : 0.55
    x.equipment.speed = 1.5
  })
  if (!i) {
    line.splice(3)
    line[2].equipment.next = ''
    line[0].equipment.cycle = 0.2
  }
  if (i === 2) {
    const bin = make('Industrial Container', [3, 0, 2], { name: 'Metal bin', color: '#f49b45' })
    line[4].equipment.branch = bin.id
    line.push(bin)
  }
  if (i === 3) {
    const a = make('Water Tank', [-2, 0, 0]),
      b = make('Mixing Tank', [2, 0, 0]),
      p = make('Industrial Pump'),
      c = make('Compressor', [0, 0, -2])
    p.position = [0, 0, 0]
    p.equipment.source = a.id
    p.equipment.destination = b.id
    return [a, p, b, c]
  }
  if (i === 4) line[3].equipment.failureAt = 8
  return line
}
