import * as T from 'three'
import type { Item, Project } from '../../core/project/model'
import { mesh, box, cyl, ball, dark, steel, amber } from '../../core/rendering/parts'
import { chargers, has, type Mobility, type Car } from './catalog'
import { angles, rad } from './dynamics'
import { isLink, segment } from './network'
import type { TransportEngine } from './engine'
function vehicle(n: T.Group, c: Car, k: string) {
  const l = c.length,
    w = c.width,
    h = c.height,
    bus = k.includes('Bus') || k.includes('Shuttle'),
    truck = k.includes('Truck') || k.includes('Van') || k.includes('Delivery'),
    body = new T.Group()
  body.name = 'shell'
  n.add(body)
  const glass = '#18354d',
    wheel = '#101820',
    ev = '#33d7b2'
  mesh(n, box(l * 0.93, 0.17, w * 0.92), 0, c.radius, 0, dark)
  mesh(body, box(l, h * 0.37, w), 0, h * 0.38)
  mesh(body, box(l * 0.96, 0.09, w * 1.02), 0, h * 0.23, 0, dark)
  for (const side of [-1, 1]) {
    mesh(
      body,
      box(0.09, 0.13, w * 0.24),
      l * 0.498,
      h * 0.48,
      w * 0.32 * side,
      '#e3fbff',
      'front' + side,
    )
    mesh(body, box(0.1, 0.12, w * 0.27), -l * 0.5, h * 0.47, w * 0.31 * side, '#eb543e', 'stop' + side)
  }
  if (bus) {
    mesh(body, box(l * 0.99, h * 0.47, w * 0.99), 0, h * 0.75)
    for (let i = 0; i < 8; i++)
      mesh(body, box(l * 0.109, h * 0.24, w * 1.01), (l * (i - 3.5)) / 8, h * 0.77, 0, glass)
    mesh(body, box(0.06, h * 0.35, w * 0.88), l * 0.5, h * 0.74, 0, glass)
  } else if (truck) {
    mesh(body, box(l * 0.62, h * 0.74, w * 1.04), -l * 0.18, h * 0.65, 0, '#b5cada')
    mesh(body, box(l * 0.29, h * 0.44, w * 0.95), l * 0.34, h * 0.69)
    mesh(body, box(l * 0.3, h * 0.2, w * 0.965), l * 0.34, h * 0.76, 0, glass)
  } else {
    mesh(body, box(l * 0.56, h * 0.38, w * 0.87), -l * 0.035, h * 0.73, 0, glass)
    mesh(body, box(l * 0.55, h * 0.07, w * 0.91), -l * 0.035, h * 0.94)
    for (const side of [-1, 1]) {
      mesh(body, box(0.09, h * 0.42, w * 0.9), -0.13, h * 0.72, 0)
      mesh(body, box(l * 0.21, h * 0.04, w * 0.85), side * l * 0.31, h * 0.72, 0, glass).rotation.z =
        -side * 0.75
    }
    if (c.service === 'Taxi') mesh(body, box(0.48, 0.16, 0.55), 0, h + 0.06, 0, amber)
  }
  for (const axle of [-1, 1])
    for (const side of [-1, 1]) {
      const carrier = new T.Group()
      carrier.position.set((axle * c.base) / 2, c.radius, (side * c.track) / 2)
      carrier.name = 'wheel' + axle + side
      n.add(carrier)
      const tire = mesh(carrier, cyl(c.radius, w * 0.13).rotateX(Math.PI / 2), 0, 0, 0, wheel)
      mesh(tire, cyl(c.radius * 0.64, w * 0.14).rotateX(Math.PI / 2), 0, 0, 0, steel)
      mesh(tire, box(c.radius, 0.055, w * 0.15), 0, 0, 0, dark)
    }
  if (c.display === 'Cutaway') body.visible = false
  if (c.display === 'Exploded') body.position.y = h
  for (const [i, v] of c.components.entries())
    if (v.enabled) {
      const [x, y, z] = v.position
      mesh(
        n,
        v.type === 'Shaft'
          ? cyl(0.08, l * 0.54).rotateZ(Math.PI / 2)
          : v.type === 'Battery'
            ? box(l * 0.44, 0.18, w * 0.72)
            : box(0.4, 0.31, 0.45),
        x,
        y + (c.display === 'Exploded' ? i * 0.35 : 0),
        z,
        v.type === 'Battery' ? ev : i % 2 ? steel : amber,
        v.type,
      )
    }
  if (c.show) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(61 * 3), 3))
    const cloud = new T.Points(geometry, new T.PointsMaterial({ color: 0x41f5dd, size: 0.25 }))
    cloud.name = 'lidar'
    cloud.visible = false
    cloud.frustumCulled = false
    n.add(cloud)
  }
}
export function transportModel(o: Item, index: Map<string, Item>) {
  const n = new T.Group(),
    v = o.transit!
  if (v.car) vehicle(n, v.car, o.kind)
  else if (isLink(o)) {
    const e = segment(o, index)
    if (!e) {
      mesh(n, box(0.5, 0.5, 0.5), 0, 0, 0, '#ef5858')
      return n
    }
    const r = o.transit.road,
      width = r.lanes * r.laneWidth,
      N = Math.max(4, Math.min(100, Math.ceil(e.length / 4)))
    const strips = (offset: number, w: number, y: number, color: string, dash = false) => {
      const coords: number[] = []
      function at(i: number, d: number) {
        const u = i / N,
          t = e!.curve.getTangentAt(u),
          p = e!.curve.getPointAt(u).addScaledVector(new T.Vector3(-t.z, 0, t.x).normalize(), d)
        return [p.x, p.y + y, p.z]
      }
      for (let i = 0; i < N; i++) {
        if (dash && i % 2) continue
        const a = at(i, offset - w / 2),
          b = at(i, offset + w / 2),
          c = at(i + 1, offset - w / 2),
          d = at(i + 1, offset + w / 2)
        coords.push(...a, ...b, ...c, ...b, ...d, ...c)
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
      g.computeVertexNormals()
      mesh(n, g, 0, 0, 0, color)
    }
    strips(0, width, 0.018, r.closed ? '#713940' : '#394654')
    for (let i = 0; i <= r.lanes; i++) {
      const middle = !r.oneWay && i * 2 === r.lanes
      strips(
        -width / 2 + i * r.laneWidth,
        0.11,
        0.04,
        middle ? '#ffd05a' : '#e1eef4',
        !!i && i < r.lanes && !middle,
      )
    }
  } else if (v.node) {
    const a = v.node
    mesh(n, box(a.length, 0.05, a.width), 0, -0.016, 0, o.kind === 'Parking Area' ? '#28776f' : dark)
    if (a.signal) {
      for (const axis of [0, 1]) {
        const sign = axis ? -1 : 1
        mesh(n, cyl(0.075, 3.4), 4 * sign, 1.7, 4, dark)
        mesh(n, box(0.6, 1.6, 0.56), 4 * sign, 3.4, 4, dark)
        for (const [j, k] of ['Red', 'Yellow', 'Green'].entries())
          mesh(
            n,
            ball(0.205),
            4 * sign,
            3.88 - j * 0.48,
            4.25,
            ['#fc604e', '#ffd256', '#36e49e'][j],
            k + axis,
          )
      }
    } else if (has(chargers, o.kind)) {
      mesh(n, box(0.85, 1.95, 0.7), 0, 1, -3, '#26ac8f')
      mesh(n, box(0.5, 0.45, 0.1), 0, 1.4, -2.63, dark)
    } else if (!o.kind.includes('Junction')) {
      mesh(n, cyl(0.07, 2.1), 0, 1, -3, steel)
      mesh(n, box(1.1, 0.72, 0.16), 0, 2.12, -3, undefined)
    }
  } else if (o.kind === 'Pedestrian') {
    mesh(n, cyl(0.23, 1.42), 0, 0.71, 0, amber)
    mesh(n, ball(0.2), 0, 1.62, 0, steel)
  } else if (o.kind === 'Traffic Cone') mesh(n, cyl(0.05, 1, 0.4), 0, 0.5, 0, amber)
  else mesh(n, box(1, 1, 1), 0, 0.5, 0, amber)
  return n
}
export function resetPose(n: T.Object3D) {
  n.traverse((x) => {
    if (x.name.startsWith('wheel')) {
      x.rotation.y = 0
      x.children[0].rotation.z = 0
    }
    if (x.name === 'lidar') x.visible = false
  })
}
export function animate(e: TransportEngine, p: Project, nodes: Map<string, T.Object3D>) {
  for (const [id, s] of e.states) {
    const n = nodes.get(id)
    if (!n || !s.started) continue
    n.position.copy(s.pos)
    n.position.y += 0.06
    n.rotation.y = -s.yaw
    const steering = angles(s.c, s.d.angle)
    for (const axle of [-1, 1])
      for (const side of [-1, 1]) {
        const w = n.getObjectByName('wheel' + axle + side)
        if (w) {
          w.rotation.y = -steering.wheel(axle === 1, side)
          w.position.y = s.c.radius + s.d.wheelZ
          w.children[0].rotation.z = -s.d.spin
        }
      }
    const body = n.getObjectByName('shell')
    if (body) body.position.y = (s.c.display === 'Exploded' ? s.c.height : 0) + s.d.lift
    const cloud = n.getObjectByName('lidar') as T.Points
    if (cloud) {
      cloud.visible = !!s.rays.length
      const a = cloud.geometry.getAttribute('position')
      s.rays.forEach((v, i) => {
        const angle = (s.c.angle + (0.5 - i / 60) * s.c.fov) * rad
        a.setXYZ(i, v * Math.cos(angle) + s.c.mount[0], s.c.mount[1], v * Math.sin(angle) + s.c.mount[2])
      })
      a.needsUpdate = true
    }
    for (const side of [-1, 1]) {
      for (const part of ['front', 'stop']) {
        const m = n.getObjectByName(part + side) as T.Mesh<T.BoxGeometry, T.MeshStandardMaterial>
        if (m)
          m.material.emissive.set(
            part === 'front'
              ? p.mobility.night
                ? '#ffffee'
                : '#000000'
              : s.d.metrics['Brake N']
                ? '#ff3020'
                : '#000000',
          )
      }
    }
  }
  for (const [id, colors] of e.lights)
    colors.forEach((v, i) => {
      for (const x of ['Red', 'Yellow', 'Green']) {
        const lamp = nodes.get(id)?.getObjectByName(x + i) as T.Mesh<
          T.SphereGeometry,
          T.MeshStandardMaterial
        >
        if (lamp) {
          lamp.material.color.set(
            x !== v ? '#263341' : x === 'Green' ? '#36e49e' : x === 'Red' ? '#ff4939' : '#ffce4b',
          )
          lamp.material.emissive.copy(lamp.material.color).multiplyScalar(x === v ? 0.8 : 0)
        }
      }
    })
}
export function follow(
  cam: T.Camera,
  target: T.Vector3,
  mode: Mobility['camera'],
  e: TransportEngine,
  id?: string,
) {
  const s = e.states.get(id ?? '') ?? e.states.values().next().value
  if (!s || mode === 'Orbit') return
  const dir = new T.Vector3(Math.cos(s.yaw), 0, Math.sin(s.yaw)),
    driver = mode === 'Driver',
    top = mode === 'Top'
  cam.position
    .copy(s.pos)
    .addScaledVector(dir, top ? -0.01 : driver ? s.c.base * 0.3 : mode === 'Chase' ? -10 : -17)
  cam.position.y += top ? 42 : driver ? s.c.height + 0.27 : mode === 'Chase' ? 4 : 9
  target.copy(s.pos).addScaledVector(dir, top ? 0 : driver ? 20 : 4)
  cam.lookAt(target)
}
