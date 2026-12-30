import { make, blank, type V, type Item } from '../../core/project/model'
import { hazards, workers, has, safety, type safetyKinds } from './catalog'
import type { Prop } from './engine'
import { component, preset as building } from '../building/design'
import { exercise } from '../electrical/examples'
import { example as robot, create } from '../robotics/examples'
import { example as fluid } from '../fluid/examples'
export type Kind = (typeof safetyKinds)[number]
export const names = [
  'Mechanical Workshop Safety',
  'Conveyor Factory Safety',
  'Press Machine Safety',
  'Construction Site Safety',
  'Scaffold Safety Training',
  'Electrical Control Room Safety',
  'Chemical Storage Safety',
  'Fire Evacuation Training',
  'Confined Space Training',
  'Warehouse and Forklift Safety',
  'Industrial Robot Safety',
  'Data Center Safety',
  'Ergonomic Workplace',
  'Integrated Risk Assessment',
  'Virtual Industrial Safety Training Center',
]
export function prop(k: Kind, position: V = [0, 0, 0], target = '') {
  const risk = has(hazards, k)
  return make(k, position, {
    safety: safety.parse({ target }),
    color: risk ? '#ff5533' : '#f4b446',
    opacity: risk ? 0.58 : 1,
  }) as Prop
}
export function example(i: number) {
  const p = blank(names[i] ?? 'Shaft'),
    objects = p.objects,
    t = p.training
  t.goal = names[i] ?? 'Shaft'
  function add(k: Kind, x = 0, z = 0, y = 0) {
    const o = prop(k, [x, y, z])
    objects.push(o)
    return o
  }
  const worker = add(
    i === 3 || i === 4
      ? 'Construction Worker'
      : i === 5
        ? 'Electrical Technician'
        : i === 6
          ? 'Chemical Plant Worker'
          : i === 9
            ? 'Warehouse Worker'
            : 'Factory Worker',
    -3,
    1,
  )
  worker.safety.route = [
    [0, 0, 0.5],
    [3, 0, 1],
  ]
  let target: Item | undefined
  if (i === 0 || i === 13 || i === 15) {
    target = make(i === 15 ? 'Shaft' : 'Spur Gear', [-0.6, 1, 0])
    objects.push(target)
    if (i !== 15) {
      const b = make('Spur Gear', [0.6, 1, 0])
      b.drive.driver = target.id
      b.rotation[2] = 9
      objects.push(b)
    }
  }
  if (i === 1 || i === 2) {
    target = make(i === 1 ? 'Belt Conveyor' : 'Hydraulic Press', [0, 0, 0])
    target.equipment.feed = true
    objects.push(target)
  }
  if (i === 3 || i === 4) {
    objects.push(component('Floor', [0, 2, 0]))
    target = add(i === 3 ? 'Work Platform' : 'Scaffold', 0, 0, 2)
    add('Safety Ladder', -3, 0, 0.2)
    worker.position[1] = 2.1
    worker.safety.route = [[0, 2.1, 0.2]]
    const demo = make('Box', [2, 3, 0])
    demo.scale = [0.3, 0.3, 0.3]
    objects.push(demo)
  }
  if (i === 5) {
    const v = exercise(12)
    objects.push(...v.objects)
    p.control = v.control
    target = v.objects[0]
    add('Warning Sign', 1, -1)
  }
  if (i === 6) {
    target = add('Chemical Container')
    add('Local Ventilation', 1.4, -1)
    worker.safety.task = 'Inspecting'
  }
  if (i === 7) {
    objects.push(component('Office', [0, 1.5, 0]))
    add('Emergency Exit', 3, 0)
    add('Assembly Point', 5, 0)
    add('Fire Alarm', 0, -2)
    add('Smoke Detector', -2, -2)
    add('Blocked Route')
    add('Factory Worker', -3, -1)
    t.alarm = true
  }
  if (i === 8) {
    target = add('Manhole')
    add('Gas Monitor', 1, -1)
    const v = fluid(9)
    p.fluid = v.fluid
    objects.push(...v.objects)
    worker.safety.task = 'Inspecting'
  }
  if (i === 9) {
    target = create('AGV', [-2, 0, 0])
    target.robot!.points[0].q = [3, 0, 0]
    objects.push(target)
    add('Forklift', 2, -2)
    add('Training Load', 3, -2).safety.route = [
      [-2, 0, -2],
      [-2, 1, -2],
    ]
  }
  if (i === 10) {
    const v = robot(0)
    objects.push(...v.objects)
    target = v.objects[0]
  }
  if (i === 11) {
    const v = building(9)
    objects.push(...v.objects)
    p.climate = v.climate
    target = v.objects.find((o) => o.kind === 'Server Rack')
  }
  if (i === 12) {
    target = add('Training Table')
    worker.position = [0, 0, -0.8]
    worker.safety.pose = 'Bending'
    worker.safety.task = 'Working'
  }
  if (i === 13) {
    add('Chemical Exposure', 2.4, -1.5)
    add('Chemical Container', 2.4, -1.5)
    add('Noise Hazard', -2, -2)
    add('Noise Meter', -2, -2)
  }
  if (i === 14) {
    const zones = [
      'In-running nip',
      'Falling',
      'Electrical Hazard',
      'Chemical Exposure',
      'Fire Hazard',
      'Confined Space',
      'Noise Hazard',
      'Ergonomic Hazard',
      'Restricted Area',
      'Falling Object',
    ] as const
    worker.safety.route = []
    zones.forEach((k, j) => {
      const x = ((j % 5) - 2) * 4,
        z = j < 5 ? -3 : 3
      const a = add(k, x, z)
      const obj =
        j === 0
          ? make('Spur Gear', [x, 1, z])
          : j === 8
            ? create('Six-axis', [x, 0, z])
            : prop(
                (
                  [
                    'Roller',
                    'Scaffold',
                    'Warning Sign',
                    'Chemical Container',
                    'Fire Alarm',
                    'Manhole',
                    'Noise Meter',
                    'Training Table',
                    'Safety Fence',
                    'Safety Helmet',
                  ] as const
                )[j],
                [x, 0, z],
              )
      objects.push(obj)
      a.safety.target = obj.id
      worker.safety.route.push([x, 0, z + 1.6])
    })
  } else {
    const risk = add(
      (
        [
          'In-running nip',
          'Tangential nip',
          'Crushing',
          'Falling',
          'Falling',
          'Electrical Hazard',
          'Chemical Exposure',
          'Fire Hazard',
          'Confined Space',
          'Vehicle Collision',
          'Restricted Area',
          'Thermal Hazard',
          'Ergonomic Hazard',
          'In-running nip',
          'Restricted Area',
          'Entanglement',
        ] as const
      )[i],
      0,
      i === 7 ? -2 : 0,
      i === 3 || i === 4 ? 2.1 : 0,
    )
    risk.safety.target = target?.id ?? ''
    if (i === 8) risk.safety.target = objects.find((x) => x.line?.from)?.id ?? ''
    if (i === 11 && target) risk.position = [target.position[0], 0, target.position[2]]
    if (i === 10 || i === 2) {
      const gate = add('Interlocked Guard')
      gate.safety.target = risk.id
    }
  }
  return {
    p,
    selected:
      objects.find((o) => o.safety && has(hazards, o.kind)) ??
      objects.find((o) => has(workers, o.kind))!,
  }
}
