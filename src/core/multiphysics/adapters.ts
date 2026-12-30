import type { Runtime } from '../simulation/Runtime'
import type { Item, Project } from '../project/model'
import { domain } from './graph'
import type { Kernel } from './coupling'
import type { Part } from '../../modules/fluid/design'
import { soc } from '../../modules/transportation/fleet'
export function read(rt: Runtime, o: Item): Record<string, number | undefined> {
  const id = o.id,
    body = rt.physics?.bodies.get(id),
    row: Record<string, number | undefined> = { position: body?.translation().x ?? o.position[0] }
  switch (domain(o)) {
    case 'Energy': {
      const a = rt.energy.values.get(id)
      row.power = a?.['Bus kW']
      row.soc = a?.['SOC %']
      break
    }
    case 'Mechanical': {
      const m = rt.motion.state.get(id)
      row.rpm = m?.rpm
      row.torque = m?.torque
      break
    }
    case 'Industrial': {
      const m = rt.factory.machines.get(id)
      if (m) row.running = +m.active
      break
    }
    case 'Electrical': {
      const r = rt.electrical.sample(id)
      row.voltage = r['Voltage V']
      row.current = r['Current A']
      break
    }
    case 'Robotics': {
      const r = rt.robot.states.get(id)
      if (r) row.complete = +r.done
      break
    }
    case 'Building': {
      const r = rt.building.values.get(id)
      if (r) {
        row.power = r['Zone kW'] ?? r['IT kW'] ?? r['Input kW'] ?? r['Aux kW']
        row.temperature = r['Indoor °C']
      }
      break
    }
    case 'Fluid': {
      const r = rt.fluid.values(o as Part)
      row.flow = r['Flow L/s']
      row.massFlow = r['Mass kg/s']
      row.pressure = r['Absolute kPa']
      break
    }
    case 'Transport': {
      const r = rt.transport.states.get(id)
      if (r) {
        row.soc = soc(r)
        row.velocity = r.d.v
        row.position = r.pos.x
      }
      break
    }
    case 'Aviation': {
      const r = rt.aviation.states.get(id)
      if (r) {
        row.altitude = r.pos.y
        row.soc = (100 * r.energy) / r.plan.usable
        row.position = r.pos.x
      }
      break
    }
    case 'Safety':
      row.alarm = +rt.safety.latched
      break
    case 'Physics':
      row.velocity = body?.linvel().x
  }
  return row
}
export function applySignals(p: Project, k: Kernel) {
  const patch = new Map<string, Item>()
  for (const e of p.system.links) {
    const o = k.net.items.get(e.to)!
    if (o.coupled) continue
    if (!k.bus.data.has(e.from + ':' + e.out) && !e.delayed) continue
    const x = k.input(o.id, e.input),
      v = patch.get(o.id) ?? { ...o }
    if (e.input === 'cooling' && o.building)
      v.building = { ...v.building!, power: Math.min(o.building.power, x / 1000) }
    else if (o.power)
      v.power = { ...o.power, enabled: o.power.enabled && x > 0, ratedKW: o.power.ratedKW * x }
    else if (o.building) v.building = { ...v.building!, power: v.building!.power * x }
    else if (o.line) {
      v.line = { ...o.line, opening: 100 * x }
      v.equipment = { ...o.equipment, rpm: o.equipment.rpm * x }
    } else if (o.robot) v.robot = { ...o.robot, speed: Math.max(0.001, o.robot.speed * x) }
    else if (o.transit?.car)
      v.transit = {
        ...o.transit,
        car: { ...o.transit.car, throttle: x * 100, target: o.transit.car.target * x },
      }
    else if (o.air?.plane) v.air = { ...o.air, plane: { ...o.air.plane, throttle: x } }
    else {
      v.equipment = {
        ...o.equipment,
        enabled: x > 0 && o.equipment.enabled,
        speed: o.equipment.speed * x,
      }
      v.drive = { ...o.drive, rpm: o.drive.rpm * x }
    }
    patch.set(o.id, v)
  }
  return patch.size ? { ...p, objects: p.objects.map((o) => patch.get(o.id) ?? o) } : p
}
