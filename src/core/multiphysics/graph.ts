import type { Item, Project } from '../project/model'
import type { Component, Link } from './schema'
import { convert } from './units'
export type Port = {
  id: string
  name: string
  domain: string
  direction: 'in' | 'out'
  unit: string
  carrier: string
  required: boolean
  min: number
  max: number
}
export function domain(o: Item) {
  if (o.coupled) return o.coupled.role
  return o.power
    ? 'Energy'
    : o.transit
      ? 'Transport'
      : o.air
        ? 'Aviation'
        : o.robot
          ? 'Robotics'
          : o.safety
            ? 'Safety'
            : o.building
              ? 'Building'
              : o.line
                ? 'Fluid'
                : o.electric
                  ? 'Electrical'
                  : o.kind === 'Industrial Motor' || o.kind === 'Shaft'
                    ? 'Mechanical'
                    : o.physics.enabled
                      ? 'Physics'
                      : 'Industrial'
}
export function ports(o: Item) {
  const list: Port[] = [],
    d = domain(o),
    c = o.coupled
  function add(name: string, unit: string, direction: 'in' | 'out', carrier = '', required = false) {
    const min = unit === 'ratio' || unit === 'bit' || carrier ? 0 : -1e15,
      max = unit === 'ratio' || unit === 'bit' ? 1 : 1e15
    list.push({ id: o.id + ':' + name, name, unit, direction, carrier, domain: d, required, min, max })
  }
  const input = (name: string, u: string, k = '', required = true) => add(name, u, 'in', k, required),
    out = (name: string, u: string, k = '') => add(name, u, 'out', k),
    command = () => input('command', 'ratio', '', false)
  if (c)
    switch (c.role) {
      case 'Supply':
        command()
        out('electrical', 'W', 'Electrical')
        out('voltage', 'V')
        out('current', 'A')
        break
      case 'Motor':
        input('feed', 'W', 'Electrical')
        command()
        out('shaft', 'W', 'Mechanical')
        out('torque', 'Nm')
        out('speed', 'RPM')
        out('heat', 'W', 'Thermal')
        break
      case 'Gear':
        input('feed', 'W', 'Mechanical')
        input('rpm', 'RPM')
        out('shaft', 'W', 'Mechanical')
        out('speed', 'RPM')
        out('torque', 'Nm')
        out('heat', 'W', 'Thermal')
        break
      case 'Pump':
        input('feed', 'W', 'Mechanical')
        input('rpm', 'RPM')
        command()
        out('hydraulic', 'W', 'Fluid')
        out('flow', 'm³/s')
        out('pressure', 'ΔPa')
        out('massFlow', 'kg/s')
        out('heat', 'W', 'Thermal')
        break
      case 'Cylinder':
        input('feed', 'W', 'Fluid')
        input('flowIn', 'm³/s')
        out('force', 'N')
        out('velocity', 'm/s')
        out('work', 'W', 'Mechanical')
        break
      case 'Exchanger':
        input('water', 'kg/s')
        out('capacity', 'W')
        out('outlet', '°C')
        out('returnFlow', 'kg/s')
        break
      case 'Heater':
        command()
        out('heat', 'W', 'Thermal')
        out('current', 'A')
        out('temperature', '°C')
        break
      case 'Beam':
        input('temperatureIn', '°C', '', false)
        input('heating', 'W', 'Thermal', false)
        out('length', 'm')
        out('temperature', '°C')
        break
      case 'Tank':
        input('inlet', 'kg/s')
        out('outlet', 'kg/s')
        out('mass', 'kg')
        break
      case 'Sensor':
        input('sense', c.signal)
        out('reading', c.signal)
        break
      case 'PID':
        input('feedback', c.signal)
        out('commandOut', 'ratio')
        break
      case 'Drive':
        input('command', 'ratio')
        out('actual', 'ratio')
        break
      case 'Asset':
        out('position', 'm')
    }
  else {
    out('position', 'm')
    if (d === 'Energy') {
      out('power', 'kW')
      if (o.power?.role === 'Battery') out('soc', '%')
      command()
    }
    if (d === 'Electrical') {
      out('voltage', 'V')
      out('current', 'A')
    }
    if (d === 'Mechanical') {
      out('rpm', 'RPM')
      out('torque', 'Nm')
      command()
    }
    if (d === 'Industrial') {
      out('running', 'bit')
      command()
    }
    if (d === 'Fluid') {
      out('flow', 'L/s')
      out('massFlow', 'kg/s')
      out('pressure', 'kPa')
      command()
    }
    if (d === 'Building') {
      out('power', 'kW')
      if (o.kind.includes('Room')) out('temperature', '°C')
      if (o.kind.includes('Chiller') || o.kind === 'CRAC Unit') input('cooling', 'W', '', false)
      command()
    }
    if (d === 'Safety') out('alarm', 'bit')
    if (d === 'Robotics') {
      out('complete', 'bit')
      command()
    }
    if (d === 'Transport' && o.transit?.car) {
      out('velocity', 'm/s')
      out('soc', '%')
      command()
    }
    if (d === 'Aviation' && o.air?.plane) {
      out('altitude', 'm')
      out('soc', '%')
      command()
    }
    if (d === 'Physics') out('velocity', 'm/s')
  }
  return list
}
export type Issue = { code: string; id: string; detail: string }
export function graph(p: Project) {
  const items = new Map(p.objects.map((o) => [o.id, o])),
    nodes = p.objects.filter((o) => o.coupled),
    registry = new Map<string, Port>(),
    issues: Issue[] = [],
    inputs = new Map<string, Link>(),
    outputs = new Set<string>()
  const problem = (code: string, id: string, detail: string) => issues.push({ code, id, detail })
  for (const o of p.objects) for (const v of ports(o)) registry.set(v.id, v)
  const counts = new Map<string, number>(),
    next = new Map<string, string[]>()
  for (const e of p.system.links) {
    const a = registry.get(e.from + ':' + e.out),
      b = registry.get(e.to + ':' + e.input),
      label = e.out + ' → ' + e.input
    if (!a || !b || a.direction !== 'out' || b.direction !== 'in') {
      problem('PORT', e.to, label)
      continue
    }
    try {
      convert(1, a.unit, b.unit)
    } catch {
      problem('UNIT_MISMATCH', e.to, a.unit + ' → ' + b.unit)
      continue
    }
    if (b.carrier && b.carrier !== a.carrier) {
      problem('CONVERTER_REQUIRED', e.to, label)
      continue
    }
    if (inputs.has(b.id) || (b.carrier && outputs.has(a.id))) {
      problem('DUPLICATE_FLOW', e.to, label)
      continue
    }
    if (e.delayed && b.carrier) {
      problem('DELAY_REQUIRES_STORAGE', e.to, label)
      continue
    }
    inputs.set(b.id, e)
    if (b.carrier) outputs.add(a.id)
    if (!e.delayed && items.get(e.from)?.coupled && items.get(e.to)?.coupled) {
      counts.set(e.to, (counts.get(e.to) ?? 0) + 1)
      const list = next.get(e.from) ?? []
      list.push(e.to)
      next.set(e.from, list)
    }
  }
  const sorted = nodes.filter((o) => !counts.has(o.id))
  for (const o of sorted)
    for (const id of next.get(o.id) ?? []) {
      const n = counts.get(id)! - 1
      counts.set(id, n)
      if (!n) sorted.push(items.get(id)!)
    }
  for (const o of nodes) {
    const c = o.coupled as Component
    if (counts.get(o.id)) problem('CYCLE', o.id, 'Delay one signal')
    if (c.min > c.max) problem('RANGE', o.id, 'min > max')
    for (const v of ports(o)) if (v.required && !inputs.has(v.id)) problem('MISSING_INPUT', o.id, v.name)
  }
  return { sorted, registry, inputs, outputs, issues, items }
}
