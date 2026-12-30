import { make, blank, id, type V, type Item } from '../../core/project/model'
import { config, robotKinds } from './catalog'
import { sensor, widget, rung, actuator } from '../electrical/catalog'
export const presets = [
  'Six-Axis Robot Arm',
  'SCARA Assembly Robot',
  'Cartesian Pick and Place',
  'Conveyor Sorting Robot',
  'Robotic Welding Cell',
  'Automated Packaging Cell',
  'Robot Palletizing System',
  'AGV Material Transport',
  'AMR Warehouse Navigation',
  'Multi-Robot Assembly Line',
  'PLC Controlled Robot Cell',
  'Integrated Smart Factory',
]
export function create(k: (typeof robotKinds)[number], p: V = [0, 0, 0]) {
  const r = config(k),
    small = k === 'Workpiece' || k === 'IK target',
    machine = r.joints.length || r.mobile
  return make(k, p, {
    robot: r,
    color: machine ? '#ff9926' : small ? '#46dabe' : '#ba5567',
    scale: small ? [0.14, 0.14, 0.14] : machine ? [1, 1, 1] : [1, 1, 1],
    opacity: k === 'Restricted area' ? 0.32 : 1,
  })
}
export function example(i: number) {
  const p = blank(presets[i]),
    c = p.control,
    o = create(
      i === 0 ? 'Six-axis' : i === 1 ? 'SCARA' : i === 7 ? 'AGV' : i === 8 ? 'AMR' : 'Cartesian',
    ),
    r = o.robot!
  p.objects.push(o)
  if (i === 7 || i === 8) {
    p.objects.push(
      create('Obstacle', [2, 0.5, 0]),
      create('Workpiece', [0, 0.54, 0]),
      create('Charge dock', [0, -0.51, 0]),
    )
    r.program = 'GRIP_CLOSE\nMOVEJ P1\nGRIP_OPEN\nHOME'
  } else if (i >= 2) {
    const pick: V = [-0.85, 0.75, 0],
      drop: V = [0.85, 0.75, i === 3 ? 0.7 : 0]
    r.points = [
      [-0.85, 0, -0.3],
      [-0.85, 0, -0.85],
      [0.85, drop[2], -0.3],
      [0.85, drop[2], -0.85],
    ].map((q, i) => ({ name: 'P' + (i + 1), q }))
    r.program =
      'MOVEJ P1\nMOVEL P2\nGRIP_CLOSE\nWAIT 0.2\nMOVEL P1\nMOVEJ P3\nMOVEL P4\nGRIP_OPEN\nMOVEL P3\nHOME'
    p.objects.push(create('Workpiece', pick))
    function table(k: (typeof robotKinds)[number], a: V) {
      const b = create(k, [a[0], 0.34, a[2]])
      b.scale = [0.7, 0.68, 0.7]
      p.objects.push(b)
    }
    if (i === 4) {
      r.tool = 'Welding'
      r.program = 'MOVEJ P2\nGRIP_CLOSE\nMOVEL P4\nGRIP_OPEN\nHOME'
      table('Weld station', pick)
    }
    if (i === 5) table('Assembly station', drop)
    if (i === 6) {
      table('Pallet', drop)
      r.points.push({ name: 'P5', q: [-0.85, 0.4, -0.85] }, { name: 'P6', q: [0.85, 0, -0.71] })
      p.objects.push(create('Workpiece', [-0.85, 0.75, 0.4]))
      r.program += '\nMOVEJ P5\nGRIP_CLOSE\nMOVEL P1\nMOVEJ P3\nMOVEL P6\nGRIP_OPEN\nHOME'
    }
    if (i === 9 || i === 11) {
      const b = create('Cartesian', [2.8, 0, 0])
      r.resource = b.robot!.resource = 'CELL 1'
      b.robot!.points = [
        { name: 'P1', q: [-1.95, 0, -0.85] },
        { name: 'P2', q: [1, 0, -0.85] },
      ]
      b.robot!.program = 'MOVEJ P1\nGRIP_CLOSE\nMOVEL P2\nGRIP_OPEN\nHOME'
      p.objects.push(b)
    }
    if (i === 3 || i >= 10) {
      r.start = 'Q0.0'
      r.stop = 'Q0.1'
      c.inputs = { 'I0.0': 1, 'I0.1': 0 }
      const sense = (item: Item, type: string, address: string) =>
        c.sensors.push(sensor.parse({ id: id(), source: item.id, type, address }))
      const row = (when: string, dest: string) => c.program.push(rung.parse({ id: id(), when, dest }))
      if (i !== 10) {
        const belt = make('Belt Conveyor', [-2.9, 0, 0])
        belt.equipment.feed = true
        p.objects.push(belt)
        sense(belt, 'Photoelectric', 'I0.4')
        row('I0.0 & !I0.3', 'Q0.2')
        c.actuators.push(
          actuator.parse({ id: id(), target: belt.id, action: 'Enable', address: 'Q0.2' }),
        )
      }
      row(i === 10 ? 'I0.0' : 'I0.0 & I0.4', 'Q0.0')
      row('I0.1', 'Q0.1')
      sense(o, 'Robot Complete', 'I0.3')
      sense(o, 'Robot Progress', 'AI0')
      ;[
        ['Toggle', 'Start', 'I0.0'],
        ['Toggle', 'Stop', 'I0.1'],
        ['Lamp', 'Complete', 'I0.3'],
        ['Progress', 'Progress', 'AI0'],
      ].forEach(([type, label, address], i) =>
        c.widgets.push(widget.parse({ type, label, address, y: 10 + i * 70, id: id() })),
      )
    }
  }
  return p
}
