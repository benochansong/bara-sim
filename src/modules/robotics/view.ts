import * as T from 'three'
import { mesh, box, cyl, steel, dark, rod, disk } from '../../core/rendering/parts'
import type { Item } from '../../core/project/model'
import { cloud, home, transform, vec } from './kinematics'
import type { Robot } from './catalog'
export function pose(n: T.Object3D, r: Robot, q: number[], closed: boolean) {
  r.joints.forEach((j, i) => {
    const m = n.getObjectByName('axis' + i)
    if (m) {
      m.matrix.copy(transform(j, q[i]))
      m.matrixWorldNeedsUpdate = true
    }
  })
  for (const s of [-1, 1]) {
    const f = n.getObjectByName('jaw' + s)
    if (f) f.position.z = s * (closed ? 0.075 : 0.15)
  }
  const lamp = n.getObjectByName('process')
  if (lamp) lamp.visible = closed
}
export function robotModel(o: Item) {
  const r = o.robot!,
    n = new T.Group()
  if (r.mobile) {
    mesh(n, box(0.77, 0.32, 0.61), 0, 0.26)
    mesh(n, box(0.71, 0.05, 0.55), 0, 0.44, 0, dark)
    for (const s of [-1, 1]) mesh(n, disk(r.wheel, 0.08), 0, r.wheel, (s * r.track) / 2, dark)
    mesh(n, cyl(0.09, 0.08), 0.29, 0.5, 0, '#55f5dd')
  } else if (r.joints.length) {
    mesh(n, cyl(0.32, 0.16, 0.38), 0, 0.08, 0, dark)
    let parent = n
    r.joints.forEach((j, i) => {
      const pivot = new T.Group()
      pivot.matrixAutoUpdate = false
      pivot.name = 'axis' + i
      parent.add(pivot)
      const v = vec(j.link)
      if (vec(j.offset).length())
        rod(mesh(parent, box(1, 0.14, 0.14), 0, 0, 0, steel), new T.Vector3(), vec(j.offset))
      if (j.type === 'Prismatic') {
        const a = vec(j.axis).normalize()
        rod(
          mesh(parent, box(1, 0.07, 0.07), 0, 0, 0, dark),
          a.clone().multiplyScalar(j.min),
          a.clone().multiplyScalar(j.max),
        )
      }
      const h = 0.145 - i * 0.009
      mesh(pivot, cyl(Math.max(0.08, h), 0.21), 0, 0, 0, dark).quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        vec(j.axis).normalize(),
      )
      mesh(pivot, cyl(Math.max(0.055, h - 0.035), 0.225), 0, 0, 0, steel).quaternion.copy(
        pivot.children[0].quaternion,
      )
      if (v.length()) rod(mesh(pivot, box(1, 0.16, 0.16)), new T.Vector3(), v)
      if (r.axes) pivot.add(new T.AxesHelper(0.35))
      parent = new T.Group()
      parent.position.copy(v)
      pivot.add(parent)
    })
    const end = new T.Group()
    end.position.copy(vec(r.tcp))
    parent.add(end)
    if (r.axes) end.add(new T.AxesHelper(0.22))
    mesh(end, box(0.08, 0.13, 0.26), -0.12, 0, 0, steel)
    if (r.tool.includes('finger')) {
      for (const s of [-1, 1]) mesh(end, box(0.2, 0.06, 0.036), 0, 0, 0, dark, 'jaw' + s)
      if (r.tool === 'Three finger') mesh(end, box(0.18, 0.04, 0.04), 0, 0.09, 0, dark)
    } else {
      mesh(end, disk(0.055, 0.16), -0.06, 0, 0, dark).rotation.y = Math.PI / 2
      mesh(end, new T.SphereGeometry(0.052), 0, 0, 0, '#ff6130', 'process')
    }
    if (r.cloud)
      n.add(
        new T.Points(
          new T.BufferGeometry().setFromPoints(cloud(r)),
          new T.PointsMaterial({ color: 0x50eafa, size: 0.025 }),
        ),
      )
    pose(n, r, home(r), r.closed)
  } else mesh(n, box(1, 1, 1))
  return n
}
