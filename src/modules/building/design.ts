import { id, make, blank, type Item, type V } from '../../core/project/model'
import { building, rooms, ducts, walls, has, layer, type buildingKinds } from './catalog'
import { example } from '../fluid/examples'
import { actuator, rung, sensor, widget } from '../electrical/catalog'
import type { Element } from './engine'
export type Kind = (typeof buildingKinds)[number]
export function component(k: Kind, pos: V = [0, 0, 0], zone = '', floor = 1) {
  const room = has(rooms, k),
    wall = has(walls, k),
    duct = has(ducts, k),
    pipe = k.endsWith('Pipe'),
    rack = k.includes('Rack')
  const scale: V = room
    ? [8, 3, 6]
    : ['Floor', 'Ceiling', 'Roof'].includes(k)
      ? [8, 0.12, 6]
      : k === 'Window'
        ? [2, 1.4, 0.06]
        : wall
          ? [8, 3, 0.15]
          : duct
            ? [3, 0.35, 0.45]
            : pipe
              ? [3, 0.12, 0.12]
              : rack
                ? [0.65, 2, 1]
                : [1.5, 1, 1]
  return make(k, pos, {
    building: building.parse({
      zone,
      floor,
      layers: k === 'Window' ? [layer(3, 0.012)] : undefined,
      power: k.includes('Boiler') ? 20 : rack ? 5 : 8,
    }),
    scale,
    color: room
      ? '#3587ae'
      : wall
        ? '#b4c9dd'
        : pipe
          ? '#348aca'
          : rack
            ? '#3b556e'
            : duct
              ? '#779ab2'
              : '#269591',
    opacity: wall ? 0.38 : 1,
  }) as Element
}
export const presets = [
  'Residential HVAC System',
  'Office Building HVAC',
  'School Ventilation System',
  'Commercial Building Cooling',
  'Central Chilled Water System',
  'Boiler Heating System',
  'Cooling Tower Circulation System',
  'Heat Pump Building System',
  'Building Water Supply System',
  'Small Data Center',
  'Large Data Center Cooling',
  'Smart Building Automation',
  'Industrial Factory HVAC',
  'Energy Efficient Building',
]
export function preset(i: number) {
  const p = blank(presets[i]),
    server = i === 9 || i === 10,
    winter = i === 5 || i === 7
  const room = component(
    server
      ? 'Server Room'
      : i === 0
        ? 'Residential Room'
        : i === 2
          ? 'Classroom'
          : i === 12
            ? 'Factory'
            : 'Office',
    [0, 1.5, 0],
  )
  p.objects.push(room)
  const b = room.building
  if (winter) {
    p.climate.outdoor = -4
    b.initial = 15
    b.setpoint = 22
  }
  if (i === 2) {
    b.people = 32
    b.vent = 600
  }
  if (i === 13) {
    b.layers.push(layer(7, 0.16))
    b.recovery = 75
    b.lights = 100
  }
  function add(k: Kind, x: number, y: number, z: number) {
    const o = component(k, [x, y, z], room.id)
    p.objects.push(o)
    return o
  }
  add('Exterior Wall', 0, 1.5, -3)
  add('Window', 0, 1.6, -2.91)
  const a = add(
    i === 0
      ? 'Air Conditioner'
      : i === 2
        ? 'Heat Recovery Ventilator'
        : i === 3
          ? 'Air-Cooled Chiller'
          : i === 4
            ? 'Water-Cooled Chiller'
            : i === 5
              ? 'Hot Water Boiler'
              : i === 7
                ? 'Heat Pump'
                : server
                  ? 'CRAC Unit'
                  : 'Air Handling Unit',
    -2.65,
    0.5,
    -1.8,
  )
  if (i === 5) Object.assign(a.building, { inlet: 40, outlet: 55 })
  if (i === 7) a.building.source = -4
  if (i === 6)
    Object.assign(add('Cooling Tower', 2, 0.5, 1).building, { inlet: 35, outlet: 30, power: 1 })
  if (i === 4 || i === 8) {
    const loop = example(i === 4 ? 14 : 13)
    p.objects.push(...loop.objects)
    p.fluid = loop.fluid
    if (i === 4) a.building.pipe = loop.selected.id
    else {
      add('Water Supply Pipe', 1, 1, 2).building.pipe = loop.selected.id
      add('Drainage Pipe', 1, 0.24, 2).building.pipe = loop.selected.id
      add('Sink', 2, 0.55, 1)
    }
  }
  if (server) {
    const count = i === 9 ? 4 : 20
    a.building.power = count * 6
    b.vent = 40
    for (let j = 0; j < count; j++)
      add('Server Rack', -1.7 + (j % 5), 1, -2.25 + Math.floor(j / 5) * 1.45)
    add('UPS', -3, 0.5, 1).building.power = count * 0.15
    add('Power Distribution Unit', -3, 0.5, 2.3).building.power = count * 0.05
  }
  if (['Air Handling Unit', 'Heat Recovery Ventilator'].includes(a.kind)) {
    const d = add('Rectangular Duct', -1.2, 2.6, -1.8)
    d.building.from = a.id
    add('Circular Duct', 1.8, 2.6, -1.8).building.from = d.id
  }
  if (i === 11) {
    const c = p.control
    c.sensors.push(sensor.parse({ id: id(), source: room.id, type: 'Zone temperature', address: 'AI0' }))
    c.program.push(rung.parse({ id: id(), when: 'AI0>23', dest: 'Q0.0' }))
    c.actuators.push(actuator.parse({ id: id(), target: a.id, action: 'Enable', address: 'Q0.0' }))
    c.widgets.push(widget.parse({ id: id(), type: 'Number', address: 'AI0', label: 'Indoor °C' }))
  }
  return p
}
export function duplicate(objects: Item[], floor: number, height: number) {
  const list = objects.filter((a) => a.building?.floor === floor),
    ids = new Map(list.map((x) => [x.id, id()]))
  return list.map((o) => {
    const b = o.building!
    return {
      ...o,
      id: ids.get(o.id)!,
      position: [o.position[0], o.position[1] + height, o.position[2]] as V,
      building: {
        ...b,
        floor: floor + 1,
        zone: ids.get(b.zone) ?? '',
        from: ids.get(b.from) ?? '',
        adjacent: ids.get(b.adjacent) ?? '',
      },
    }
  })
}
