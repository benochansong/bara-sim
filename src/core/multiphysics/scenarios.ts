import { blank, make, physics, type Project, type Item, type V } from '../project/model'
import { example as renewable, unit } from '../../modules/energy/design'
import { example as air } from '../../modules/aviation/design'
import { example as cars } from '../../modules/transportation/design'
import { example as robots } from '../../modules/robotics/examples'
import { example as pipes } from '../../modules/fluid/examples'
import { prop } from '../../modules/safety/examples'
import { component, link, type Component } from './schema'
export function node(role: Component['role'], position: V, options: Partial<Component> = {}) {
  return make(role, position, {
    physics: physics.parse({ enabled: false }),
    coupled: component.parse({
      role,
      material: ['Pump', 'Exchanger', 'Tank'].includes(role) ? 'Water' : 'Carbon Steel',
      efficiency: role === 'Pump' ? 0.8 : 0.9,
      ...options,
    }),
  })
}
export function connect(
  p: Project,
  from: Item,
  out: string,
  to: Item,
  input: string,
  delayed = false,
  initial = 0,
) {
  p.system.links.push(link.parse({ from: from.id, out, to: to.id, input, delayed, initial }))
}
export const names = [
  'Smart Factory',
  'Data Center',
  'Electric Mobility',
  'UAM Vertiport',
  'GOHEUNG FUTURE INDUSTRIAL & MOBILITY ECOSYSTEM',
]
export const labs = [
  'Electric motor',
  'Motor and pump',
  'Hydraulic actuator',
  'Heat exchange',
  'Electrical heating',
  'Thermal expansion',
  'Closed loop',
  'Solar and battery',
  'Production efficiency',
  'Server cooling',
  'Robotaxi fleet',
  'Air charging',
  'Conservation',
  'Parameter sweep',
  'Future city',
]
export function lab(i: number) {
  if (i === 7) {
    const p = renewable(10)
    p.system.enabled = true
    p.system.scenario = 'Solar and battery'
    p.grid.speed = 1
    return p
  }
  if ((i >= 8 && i <= 11) || i === 14) return scenario(i === 14 ? 4 : i - 8)
  const p = blank(labs[i])
  p.system.enabled = true
  p.system.scenario = labs[i]
  const add = (role: Component['role'], opts: Partial<Component> = {}) => {
    const o = node(role, [p.objects.length * 2.4 - 3, 0, 0], opts)
    p.objects.push(o)
    return o
  }
  if (i === 4 || i === 5 || i === 6) {
    if (i === 5) add('Beam', { deltaK: 50 })
    else {
      const heater = add('Heater', { currentA: 10, massKg: 0.5 })
      if (i === 6) {
        const sensor = add('Sensor'),
          pid = add('PID', { kp: 0.1 }),
          drive = add('Drive')
        connect(p, heater, 'temperature', sensor, 'sense')
        connect(p, sensor, 'reading', pid, 'feedback')
        connect(p, pid, 'commandOut', drive, 'command')
        connect(p, drive, 'actual', heater, 'command', true, 0)
      }
    }
  } else {
    const supply = add('Supply'),
      motor = add('Motor')
    connect(p, supply, 'electrical', motor, 'feed')
    if (i !== 0) {
      const pump = add('Pump')
      connect(p, motor, 'shaft', pump, 'feed')
      connect(p, motor, 'speed', pump, 'rpm')
      if (i === 2) {
        const c = add('Cylinder')
        connect(p, pump, 'flow', c, 'flowIn')
        connect(p, pump, 'hydraulic', c, 'feed')
      } else {
        const hx = add('Exchanger')
        connect(p, pump, 'massFlow', hx, 'water')
        if (i === 12) {
          const tank = add('Tank')
          connect(p, hx, 'returnFlow', tank, 'inlet')
          const beam = add('Beam', { deltaK: 0 })
          connect(p, motor, 'heat', beam, 'heating')
        }
      }
    }
  }
  p.view.eye = [7, 5, 10]
  p.view.target = [1, 1, 0]
  return p
}
export function scenario(i: number) {
  const p = renewable([12, 13, 15, 18, 18][i]),
    city = i === 4,
    factory = i === 0 || city,
    dc = i === 1 || city,
    flight = i === 3 || city,
    mob = i === 2 || city
  p.name = names[i]
  p.system.enabled = true
  p.system.scenario = p.name
  p.climate.rate = 1
  p.grid.speed = 1
  p.objects = p.objects.filter((o) => !o.air && !o.transit && (mob || o.power?.source !== 'EV'))
  const bus = p.objects.find((o) => o.power?.role === 'Bus')!
  p.objects.push(prop('Emergency Stop Button', [0, 0.6, 4]))
  if (factory) {
    const robot = robots(10),
      motor = make('Industrial Motor', [-3, 0, 2])
    if (city) {
      const line = renewable(12)
      for (const o of line.objects.filter((x) => !x.power)) {
        o.position[2] += 8
        p.objects.push(o)
      }
      p.objects.push(unit('Industrial Factory', [14, 0, 5], bus.id, { source: 'Factory' }))
    }
    p.control = robot.control
    p.objects.push(...robot.objects, motor)
    const belt = p.objects.find((o) => o.kind === 'Belt Conveyor')!
    belt.equipment.motor = motor.id
    motor.drive.rpm = 1450
    motor.drive.running = true
    p.control.program[0].when = 'I0.0 & I0.2'
    p.control.sensors.push({
      ...robot.control.sensors[0],
      id: crypto.randomUUID(),
      source: belt.id,
      address: 'I0.2',
      type: 'Photoelectric',
    })
  }
  if (dc) {
    const loop = pipes(14),
      motor = make('Industrial Motor', [-3, 0, -4])
    motor.drive.rpm = 1450
    motor.drive.running = true
    loop.selected.equipment.motor = motor.id
    for (const o of loop.objects) o.position[2] -= 7
    p.objects.push(motor, ...loop.objects)
    p.fluid = loop.fluid
    const ac = p.objects.find((o) => o.kind === 'CRAC Unit')!
    ac.kind = 'Water-Cooled Chiller'
    ac.building!.pipe = loop.selected.id
    const heat = node('Exchanger', [5, 0, -6], { deltaK: 5 })
    p.objects.push(heat)
    connect(p, loop.selected, 'massFlow', heat, 'water')
    connect(p, heat, 'capacity', ac, 'cooling')
  }
  if (flight) {
    const a = air(16)
    p.sky = a.sky
    p.mobility = a.mobility
    for (const o of a.objects) {
      o.position[2] -= 55
      if (o.air?.plane) {
        o.air.plane.soc = 99.7
        o.air.plane.precharge = true
      }
    }
    p.objects.push(...a.objects)
  }
  if (mob) {
    const t = cars(9),
      car = t.objects[0],
      start = t.objects.find((o) => o.id === car.transit?.car?.origin)!
    start.kind = 'Fleet Charging Depot'
    start.transit!.node!.power = 80
    Object.assign(car.transit!.car!, { soc: 9.95, goal: 10.2 })
    for (const o of t.objects) o.position[2] += 25
    for (const j of t.mobility.requests) j.assigned = car.id
    p.mobility.requests.push(...t.mobility.requests)
    p.objects.push(...t.objects)
  }
  p.view.eye = i < 2 ? [21, 20, 29] : [56, 58, 72]
  p.view.target = [0, 1, i < 2 ? -5 : -9]
  return p
}
