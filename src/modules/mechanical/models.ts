import * as T from 'three'
import type { Item } from '../../core/project/model'
import { box, disk, mesh, steel, dark, amber, ball, ring, cyl, rod } from '../../core/rendering/parts'
import { gears, bearings, motors, includes } from './catalog'
const tau = Math.PI * 2
function gear(o: Item) {
  const { teeth: n, module: m, pressure } = o.drive,
    r = (n * m) / 2,
    inner = o.kind === 'Internal Gear',
    s = new T.Shape(),
    path = inner ? new T.Path() : s
  if (inner) s.absarc(0, 0, r + 2 * m, 0, tau, false)
  const taper = Math.min(0.2, Math.tan((pressure * Math.PI) / 180) / Math.PI)
  for (let i = 0; i < n; i++)
    for (const [u, v] of [
      [-0.5, -1.2],
      [-0.25 - taper, -1.2],
      [-0.25 + taper, 1],
      [0.25 - taper, 1],
      [0.25 + taper, -1.2],
    ]) {
      const a = (tau * (i + u)) / n,
        l = r + m * v * (inner ? -1 : 1)
      if (!i && u === -0.5) path.moveTo(l * Math.cos(a), l * Math.sin(a))
      else path.lineTo(l * Math.cos(a), l * Math.sin(a))
    }
  path.closePath()
  if (inner) s.holes.push(path)
  else {
    const hole = new T.Path()
    hole.absarc(0, 0, Math.min(r * 0.28, 0.13), 0, tau, true)
    s.holes.push(hole)
  }
  const g = new T.ExtrudeGeometry(s, { depth: 0.26, steps: 4, bevelEnabled: false }).translate(
    0,
    0,
    -0.13,
  )
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      a = o.kind === 'Helical Gear' ? (z * 2) / n : 0,
      q = o.kind === 'Bevel Gear' ? 1 - z : 1,
      x = p.getX(i) * q,
      y = p.getY(i) * q
    p.setXY(i, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a))
  }
  g.computeVertexNormals()
  return g
}
export function mechanical(o: Item) {
  const root = new T.Group(),
    rotor = new T.Group()
  rotor.name = 'rotor'
  root.add(rotor)
  const k = o.kind,
    d = o.drive,
    r = d.diameter / 2,
    l = d.length,
    e = d.explode ? 0.65 : 0
  if (k === 'Worm Gear') {
    mesh(rotor, disk(r * 0.5, l))
    const pts = Array.from(
      { length: 301 },
      (_, i) =>
        new T.Vector3(r * 0.54 * Math.cos(i * 0.15), r * 0.54 * Math.sin(i * 0.15), l * (i / 300 - 0.5)),
    )
    mesh(rotor, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 300, 0.06, 8), 0, 0, 0, steel)
  } else if (includes(gears, k)) {
    mesh(rotor, gear(o))
    if (k === 'Rack and Pinion') {
      const rack = new T.Group()
      rack.name = 'rack'
      root.add(rack)
      rack.position.y = (-d.teeth * d.module) / 2
      mesh(rack, box(d.module * Math.PI * 40, 0.12, 0.26), 0, -0.13, 0, steel)
      for (let i = -20; i < 20; i++)
        mesh(rack, box(d.module * 1.35, 0.12, 0.23), i * Math.PI * d.module, -0.02, 0, steel)
    }
  } else if (includes(bearings, k)) {
    mesh(root, ring(0.66, 0.8, 0.33), 0, 0, -e, steel)
    mesh(rotor, ring(0.28, 0.42, 0.33), 0, 0, e)
    const cage = new T.Group()
    cage.name = 'cage'
    root.add(cage)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      const rolling = mesh(
        cage,
        k.includes('Roller') || k.includes('Tapered')
          ? cyl(0.116, 0.29, k.includes('Tapered') ? 0.085 : 0.116).rotateX(Math.PI / 2)
          : ball(0.119),
        0.54 * Math.cos(a),
        0.54 * Math.sin(a),
        k === 'Angular Bearing' ? 0.05 : 0,
        i % 2 ? steel : amber,
        'rolling',
      )
      mesh(rolling, box(0.024, 0.022, 0.03), 0, 0, 0.115, dark)
    }
    if (k === 'Thrust Bearing') mesh(root, ring(0.32, 0.77, 0.07), 0, 0, -0.2 - e, dark)
  } else if (k === 'Pulley') {
    mesh(rotor, disk(r, 0.23))
    for (const sign of [-1, 1])
      mesh(rotor, ring(r * 0.38, r + 0.06, 0.045), 0, 0, sign * (0.14 + e), steel)
  } else if (k === 'Belt') {
    mesh(rotor, ring(r, r + 0.055, 0.16), 0, 0, 0, dark)
  } else if (k === 'Shaft') {
    mesh(rotor, disk(r, l))
    mesh(rotor, box(0.04, 0.07, l), 0, r, 0, amber)
  } else if (includes(motors, k) || String(k) === 'Industrial Motor') {
    mesh(root, disk(0.63, 1.2), 0, 0, -0.4)
    for (let i = 0; i < 20; i++) {
      const a = (i * tau) / 20
      mesh(root, box(0.05, 0.12, 1), 0.64 * Math.cos(a), 0.64 * Math.sin(a), -0.4, steel).rotation.z =
        a - Math.PI / 2
    }
    mesh(root, box(1.4, 0.12, 1.3), 0, -0.68, -0.4, dark)
    mesh(root, disk(0.56, 0.12), 0, 0, 0.23 + e, dark)
    mesh(rotor, disk(0.16, 1.4), 0, 0, 0.4 + 2 * e, steel)
    mesh(rotor, box(0.04, 0.16, 0.02), 0, 0.08, 1.11 + 2 * e, amber)
  } else if (k === 'Connecting Rod') {
    mesh(rotor, box(l, 0.16, 0.16))
    for (const sign of [-1, 1]) mesh(rotor, ring(0.09, 0.18, 0.2), (sign * l) / 2, 0, 0, steel)
  } else if (k.includes('Cam')) {
    mesh(rotor, disk(0.56, 0.18), k === 'Disc Cam' ? 0.15 : 0.28)
    mesh(root, box(0.18, 0.7, 0.18), 0, 0, 0, steel, 'follower')
  } else {
    mesh(rotor, disk(0.46, 0.22))
    mesh(rotor, disk(0.1, 0.32), 0.38, 0, 0.16, amber)
    mesh(root, box(1, 0.1, 0.09), 0, 0, 0, steel, 'link')
    mesh(root, box(0.35, 0.38, 0.3), 0, 0, 0, amber, 'slider')
    if (k === 'Four Bar') mesh(root, box(1, 0.12, 0.1), 0, 0, 0, undefined, 'rocker')
  }
  if (k !== 'Shaft' && !includes(motors, k))
    mesh(
      rotor,
      disk(0.035, 0.025),
      includes(gears, k) ? d.module * d.teeth * 0.34 : 0.34,
      0,
      0.18,
      amber,
    )
  animatePart(root, o, 0)
  if (d.path) {
    const pts = Array.from({ length: 101 }, (_, i) => linkage((i * tau) / 100, l, k === 'Four Bar').b)
    mesh(root, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 100, 0.012, 6), 0, 0, 0, amber)
  }
  if (d.cut)
    root.traverse((n) => {
      if (n instanceof T.Mesh)
        n.material.clippingPlanes = [new T.Plane(new T.Vector3(-1, 0, 0), o.position[0])]
    })
  return root
}
export function linkage(a: number, length: number, four: boolean) {
  const l = Math.max(0.5, length),
    u = new T.Vector3(0.38 * Math.cos(a), 0.38 * Math.sin(a), 0.29),
    pivot = new T.Vector3(l, 0, 0.29)
  let b = new T.Vector3(u.x + Math.sqrt(l * l - u.y * u.y), 0, 0.29)
  if (four) {
    const d = u.distanceTo(pivot),
      r = 0.75,
      x = (d * d + l * l - r * r) / (2 * d),
      h = Math.sqrt(Math.max(0, l * l - x * x)),
      dir = pivot.clone().sub(u).normalize()
    b = u
      .clone()
      .addScaledVector(dir, x)
      .addScaledVector(new T.Vector3(-dir.y, dir.x, 0), h)
  }
  return { u, b, pivot }
}
export function animatePart(n: T.Object3D, o: Item, a: number) {
  const child = (key: string) => n.getObjectByName(key)
  const rotor = child('rotor')
  if (rotor) rotor.rotation.z = a
  const cage = child('cage')
  if (cage) {
    cage.rotation.z = a * 0.39
    cage.children.forEach((c) => (c.rotation.z = -a * 2))
  }
  const rack = child('rack')
  if (rack) rack.position.x = (a * o.drive.module * o.drive.teeth) / 2
  const follower = child('follower')
  if (follower) {
    const e = o.kind === 'Disc Cam' ? 0.15 : 0.28
    follower.position.y = 0.35 + e * Math.sin(a) + Math.sqrt(0.56 ** 2 - (e * Math.cos(a)) ** 2)
  }
  const link = child('link')
  if (link) {
    const { u, b, pivot } = linkage(a, o.drive.length, o.kind === 'Four Bar')
    rod(link, u, b)
    child('slider')!.position.copy(b)
    if (child('rocker')) rod(child('rocker')!, pivot, b)
  }
}
