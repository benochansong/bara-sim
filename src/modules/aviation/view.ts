import { Group, Vector3, type Object3D, type Camera } from 'three'
import { mesh, box, cyl, ball, dark, steel } from '../../core/rendering/parts'
import type { Item, Project } from '../../core/project/model'
import type { Flight } from './engine'
import { buildingModel } from '../building/view'
import { rad } from './physics'
const cyan = '#36dacf',
  white = '#dbedff'
export function aviationModel(o: Item) {
  if (o.building?.vertices.length) return buildingModel(o)
  const n = new Group(),
    a = o.air!,
    c = a.plane
  if (c) {
    const multi = c.architecture === 'Multi',
      e = c.explode ? 2 : 0
    if (!c.inside) mesh(n, ball(1), 0, 1.6, 0, white).scale.set(3.8, 1, 1.05)
    mesh(n, ball(1), 2, 1.87, 0, dark).scale.set(1.73, 0.82, 0.94)
    mesh(n, box(3, 0.4, 1.4), 0, 1 - e, 0, cyan)
    for (const k of [-1, 1]) {
      mesh(n, box(4, 0.13, 0.18), 0, 0.22, k * 0.85, dark)
      mesh(n, box(0.18, 1, 0.15), 0, 0.65, k * 0.85, steel)
      if (!multi) {
        mesh(n, box(1.5, 0.15, c.spanM / 2), 0, 2.1 + e, (k * c.spanM) / 4, white)
        mesh(n, box(0.4, 0.1, c.spanM / 4), -1, 2.1 + e, k * c.spanM * 0.37, cyan).rotation.z =
          k * c.aileron * rad
        mesh(n, box(0.4, 0.1, c.spanM / 5), -1, 2.1 + e, k * c.spanM * 0.13, steel).rotation.z =
          c.flap * rad
      }
    }
    if (!multi) {
      mesh(n, box(3, 0.34, 0.38), -3.8, 1.8, 0, white)
      mesh(n, box(0.95, 0.12, 3.6), -5, 2, 0, cyan).rotation.z = c.elevator * rad
      mesh(n, box(0.9, 1.8, 0.12), -5, 2.6, 0, white).rotation.y = c.rudder * rad
    }
    if (c.architecture !== 'Wing')
      for (let j = 0; j < c.rotors; j++) {
        const angle = (2 * Math.PI * (j + 0.5)) / c.rotors,
          x = 3.6 * Math.cos(angle),
          z = (c.spanM / 2) * Math.sin(angle),
          y = 2.65 + e
        mesh(n, box(Math.hypot(x, z), 0.12, 0.14), x / 2, y - 0.32, z / 2, steel).rotation.y =
          -Math.atan2(z, x)
        const g = new Group()
        g.position.set(x, y, z)
        g.name = 'tilt'
        n.add(g)
        mesh(g, cyl(0.24, 0.5), 0, -0.14, 0, cyan)
        mesh(g, box(c.diameterM, 0.06, 0.14), 0, 0.15, 0, dark, 'blade')
      }
    if (!multi && c.architecture !== 'Tilt')
      mesh(n, box(0.1, c.diameterM, 0.15), 3.94, 1.7, 0, dark, 'prop')
  } else if (a.port) {
    const p = a.port
    for (let j = 0; j < p.pads; j++) {
      mesh(n, cyl(7.7, 0.22), 0, -0.15, j * 16, dark)
      for (const x of [-1.6, 1.6]) mesh(n, box(0.5, 0.05, 5), x, 0, j * 16, cyan)
      mesh(n, box(3, 0.05, 0.5), 0, 0, j * 16, cyan)
    }
    mesh(n, box(7, 4, 15), -13, 2, 0, steel)
    mesh(n, box(7.1, 1.6, 15.1), -13, 2.3, 0, dark)
    for (let j = 0; j < p.chargers; j++) mesh(n, box(1, 2, 0.8), -8, 1, j * 2, cyan)
  } else if (a.zone) {
    const z = a.zone,
      m = mesh(
        n,
        cyl(z.radiusM, Math.max(0.1, z.ceilingM - z.floorM)),
        0,
        (z.ceilingM + z.floorM) / 2,
        0,
        o.kind === 'Restricted Zone' ? '#ff5840' : cyan,
      )
    m.material.transparent = true
    m.material.opacity = 0.13
    m.material.depthWrite = false
  } else mesh(n, o.kind === 'Rotor' ? cyl(1, 0.06) : box(1, 0.25, 1), 0, 0, 0, cyan)
  return n
}
export function animate(s: Flight, nodes: Map<string, Object3D>, p: Project) {
  const n = nodes.get(s.o.id)
  if (!n) return
  n.position.copy(s.pos)
  n.rotation.set(s.roll * rad, -s.yaw, s.pitch * rad, 'YXZ')
  n.traverse((m) => {
    if (m.name === 'blade') m.rotation.y = s.spin
    if (m.name === 'tilt') m.rotation.z = -s.tilt
    if (m.name === 'prop') m.rotation.x = s.spin
  })
  for (const x of p.objects)
    if (x.air?.parent === s.o.id) {
      const m = nodes.get(x.id)
      if (m) {
        m.position
          .set(...x.position)
          .applyQuaternion(n.quaternion)
          .add(s.pos)
        m.rotation.set(...(x.rotation.map((a) => a * rad) as [number, number, number]))
        m.quaternion.premultiply(n.quaternion)
      }
    }
}
export function track(cam: Camera, target: Vector3, p: Project, s?: Flight) {
  const k = p.sky.camera
  if (!s || k === 'Orbit') return
  const dir = new Vector3(Math.cos(s.yaw), 0, Math.sin(s.yaw))
  target.copy(s.pos).y += 1.7
  cam.position.copy(target).addScaledVector(dir, -17).y += 7
  if (k === 'Ground') cam.position.set(-10, 4, 14)
  if (k === 'Top') cam.position.copy(target).add(new Vector3(0, 55, 0.01))
  if (k === 'Third person') cam.position.add(new Vector3(10, 1, 15))
  if (k === 'Cockpit') {
    cam.position.copy(target).addScaledVector(dir, 4.2)
    target.addScaledVector(dir, 30)
  }
  cam.lookAt(target)
}
