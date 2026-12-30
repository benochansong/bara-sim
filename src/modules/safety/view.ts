import * as T from 'three'
import { mesh, box, cyl, ball, rod, dark, steel, amber } from '../../core/rendering/parts'
import type { Item } from '../../core/project/model'
import { workers, hazards, guards, construction, has } from './catalog'
export function safetyModel(o: Item) {
  const n = new T.Group(),
    a = o.safety!,
    k = o.kind,
    red = '#ff5548',
    green = '#44dba6',
    yellow = '#ffcd40'
  if (has(workers, k)) {
    const hasP = (i: number) =>
      a.ppe.includes(
        (
          [
            'Safety Helmet',
            'Safety Shoes',
            'Safety Gloves',
            'Safety Glasses',
            'Face Shield',
            'Earplugs',
            'Earmuffs',
            'Respirator',
            'Protective Clothing',
            'Full Body Harness',
          ] as const
        )[i],
      )
    const torso = new T.Group()
    n.add(torso)
    torso.position.y = 0.85
    torso.rotation.x =
      ((a.bend + (a.pose === 'Bending' ? 45 : a.pose === 'Lifting' ? 28 : 0)) * Math.PI) / 180
    if (a.pose === 'Twisting') torso.rotation.y = 0.75
    mesh(torso, box(0.43, 0.55, 0.26), 0, 0.29, 0, hasP(8) ? green : amber)
    mesh(torso, ball(0.155), 0, 0.75, 0, steel)
    mesh(torso, box(0.45, 0.05, 0.275), 0, 0.2, 0, yellow)
    if (hasP(0)) {
      mesh(torso, cyl(0.18, 0.13, 0.2), 0, 0.87, 0, yellow)
      mesh(torso, cyl(0.21, 0.025), 0, 0.81, 0.035, yellow)
    }
    if (hasP(3) || hasP(4)) mesh(torso, box(0.3, hasP(4) ? 0.24 : 0.07, 0.032), 0, 0.76, 0.15, '#52c8fc')
    if (hasP(7)) mesh(torso, box(0.18, 0.105, 0.11), 0, 0.676, 0.15, dark)
    for (const side of [-1, 1]) {
      if (hasP(9)) mesh(torso, box(0.05, 0.53, 0.285), side * 0.12, 0.31, 0, dark)
      if (hasP(5) || hasP(6)) mesh(torso, ball(hasP(6) ? 0.08 : 0.032), side * 0.16, 0.75, 0, red)
      const leg = new T.Group()
      leg.position.set(side * 0.12, 0.85, 0)
      leg.name = 'leg' + side
      n.add(leg)
      leg.rotation.x = a.pose === 'Sitting' ? -1 : 0
      mesh(leg, cyl(0.09, 0.75), 0, -0.4, 0, '#364e68')
      mesh(leg, box(0.17, 0.15, 0.29), 0, -0.77, 0.05, hasP(1) ? yellow : dark)
      const arm = new T.Group()
      torso.add(arm)
      arm.position.set(side * 0.29, 0.48, 0)
      arm.rotation.x = ['Reaching', 'Carrying', 'Lifting', 'Repetitive Motion'].includes(a.pose)
        ? -1.28
        : -0.15
      mesh(arm, cyl(0.07, 0.5), 0, -0.23, 0, steel)
      mesh(arm, ball(0.09), 0, -0.51, 0, hasP(2) ? green : steel)
    }
    if (a.route.length)
      n.add(
        new T.Line(
          new T.BufferGeometry().setFromPoints(
            [
              new T.Vector3(),
              ...a.route.map((x) => new T.Vector3(...x).sub(new T.Vector3(...o.position))),
            ].map((x) => x.add(new T.Vector3(0, 0.04, 0))),
          ),
          new T.LineDashedMaterial({ color: 0x32ddff, dashSize: 0.2, gapSize: 0.08 }),
        ).computeLineDistances(),
      )
    if (a.route.length) n.children.at(-1)!.name = 'walkPath'
  } else if (has(hazards, k)) {
    if (['Tangential nip', 'In-running nip', 'Entanglement', 'Pinch Point'].includes(k)) {
      for (const s of [-1, 1]) {
        const g = new T.Group()
        n.add(g)
        g.position.set(0.6 * s, 1, 0.36)
        g.rotation.y = s > 0 ? Math.PI : 0
        mesh(g, new T.TorusGeometry(0.47, 0.021, 6, 26, Math.PI * 1.4), 0, 0, 0, amber)
        mesh(g, new T.ConeGeometry(0.08, 0.18), 0.47, 0, 0, amber).rotation.z = Math.PI
      }
    }
    mesh(
      n,
      new T.TorusGeometry(a.radius, 0.035, 8, 60).rotateX(Math.PI / 2),
      0,
      0.04,
      0,
      undefined,
      'risk',
    )
    mesh(n, cyl(a.radius, 0.018), 0, 0.023, 0)
    mesh(n, new T.ConeGeometry(0.14, 0.28), 0, 1.95, 0, undefined).rotation.z = Math.PI
    mesh(n, cyl(0.045, 0.34), 0, 2.3)
  } else if (
    has(guards, k) ||
    ['Safety Railing', 'Barricade', 'Scaffold', 'Scaffold Frame', 'Safety Ladder'].includes(k)
  ) {
    const gate = new T.Group()
    n.add(gate)
    gate.rotation.y = a.open ? Math.PI / 2 : 0
    gate.position.z = a.open ? 1.3 : 0.7
    for (const side of [-1, 1]) mesh(gate, box(0.08, 1.65, 0.08), side, 0.825, 0, yellow)
    for (let i = 0; i < 3; i++) mesh(gate, box(2, 0.055, 0.06), 0, 0.32 + i * 0.6, 0, yellow)
    if (k === 'Safety Ladder') gate.scale.x = 0.32
    if (k === 'Scaffold' || k === 'Scaffold Frame') {
      mesh(gate, box(2, 0.1, 1), 0, 1, 0, steel)
      for (const side of [-1, 1])
        rod(mesh(gate, box(1, 0.04, 0.04)), new T.Vector3(side, 0, 0), new T.Vector3(-side, 1, 0))
    }
    if (has(guards, k)) {
      for (let i = 0; i < 15; i++) mesh(gate, cyl(0.012, 1.16), i * 0.13 - 0.91, 0.92, 0, steel)
      mesh(gate, box(0.24, 0.29, 0.14), 0.98, 1, 0, a.open ? red : green)
    }
  } else if (
    ['Assembly Point', 'Emergency Exit', 'Emergency Exit Sign', 'Blocked Route', 'Fire Door'].includes(k)
  ) {
    for (const s of [-1, 1]) mesh(n, box(0.1, 2, 0.12), s * 0.69, 1, 0, steel)
    mesh(n, box(1.52, 0.35, 0.15), 0, 2.05, 0, k === 'Blocked Route' || a.open ? red : green)
    mesh(n, box(0.7, 0.06, 0.17), 0, 2.05, 0, '#ffffff')
    if (k === 'Blocked Route') mesh(n, box(1.4, 1.7, 0.15), 0, 0.85, 0, red)
  } else if (has(construction, k) || k === 'Training Table') {
    mesh(n, box(2, 0.12, 1.5), 0, k === 'Training Table' ? 0.85 : 0, 0, amber)
    if (k === 'Training Table')
      for (const s of [-1, 1]) mesh(n, box(0.09, 0.85, 1.4), s * 0.8, 0.425, 0, steel)
  } else if (['Fire Extinguisher', 'Chemical Container', 'Manhole'].includes(k)) {
    mesh(n, cyl(0.33, 0.95), 0, 0.48, 0, k === 'Fire Extinguisher' ? red : steel)
    mesh(n, cyl(0.34, 0.07), 0, 0.95, 0, dark)
    mesh(n, box(0.24, 0.24, 0.02), 0, 0.54, 0.34, red).rotation.z = Math.PI / 4
  } else if (k === 'Training Load') {
    mesh(n, box(0.78, 0.78, 0.78), 0, 0.4, 0, amber)
    for (const s of [-1, 1]) mesh(n, box(0.08, 0.81, 0.81), 0.23 * s, 0.4, 0, dark)
  } else if (k === 'Forklift' || k === 'Industrial Cart') {
    mesh(n, box(1.3, 0.65, 0.94), 0, 0.52, 0, yellow)
    for (const s of [-1, 1]) {
      mesh(n, box(0.08, 1.7, 0.1), 0.6, 0.85, s * 0.34, dark)
      mesh(n, box(0.84, 0.08, 0.14), 1, 0.14, s * 0.34, steel)
      for (const x of [-0.4, 0.4]) mesh(n, cyl(0.2, 0.14).rotateX(Math.PI / 2), x, 0.2, 0.46 * s, dark)
    }
  } else {
    mesh(n, box(0.65, 0.91, 0.6), 0, 0.46, 0, a.installed ? steel : dark)
    mesh(n, box(0.4, 0.2, 0.04), 0, 0.6, 0.31, a.open ? red : green)
    mesh(n, ball(0.13), 0, 1, 0, red, 'beacon').visible = false
  }
  return n
}
