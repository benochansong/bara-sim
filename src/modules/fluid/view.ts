import * as T from 'three'
import { mesh, box, ball, cyl, disk, steel, dark, amber } from '../../core/rendering/parts'
import { has, valves, pumps, media, type Fluid } from './catalog'
import { isPipe, isCylinder, isTank, route, capacity, type Part } from './design'
import type { FluidEngine } from './engine'
import type { Item } from '../../core/project/model'
export const colors = ['#29aaff', '#88edff', '#ffb839', '#daa651', '#ddddee', '#54d9ba']
const axis = new T.Vector3(0, 1, 0)
function segment(root: T.Group, a: T.Vector3, b: T.Vector3, r: number, name: string) {
  const delta = b.clone().sub(a),
    m = mesh(root, cyl(r, Math.max(0.001, delta.length())), 0, 0, 0, steel, name)
  m.position.copy(a).lerp(b, 0.5)
  m.quaternion.setFromUnitVectors(axis, delta.normalize())
  return m
}
export function model(o: Part, objects: Map<string, Item>) {
  const root = new T.Group(),
    l = o.line,
    k = o.kind,
    r = Math.max(0.055, l.diameter / 2 + l.wall)
  const tube = (x: number, h: number, R: number, color: string) =>
    mesh(root, cyl(R, h).rotateZ(Math.PI / 2), x, 0, 0, color)
  if (isPipe(o)) {
    const points = route(o, objects as Map<string, Part>).map((v) =>
      v
        .sub(new T.Vector3(...o.position))
        .applyQuaternion(
          new T.Quaternion()
            .setFromEuler(
              new T.Euler(...(o.rotation.map(T.MathUtils.degToRad) as [number, number, number])),
            )
            .invert(),
        ),
    )
    const path = new T.CurvePath<T.Vector3>()
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      path.add(new T.LineCurve3(a, b))
      const wall = segment(root, a, b, r, 'pipe')
      wall.userData.glass = true
      if (i > 1 && points.length < 20)
        mesh(root, ball(r * 1.03), a.x, a.y, a.z, steel, 'pipe').userData.glass = true
    }
    root.userData.path = path
    for (const [i, id] of [l.from, l.to].entries()) {
      const v = points[i ? points.length - 1 : 0]
      mesh(root, ball(r * 1.22), v.x, v.y, v.z, objects.get(id)?.line ? dark : '#ff5b42', 'port')
    }
    const count = Math.max(3, Math.min(40, Math.ceil(path.getLength() * 3)))
    const particles = new T.InstancedMesh(
      ball(r * 0.58),
      new T.MeshBasicMaterial({ color: '#42dbff' }),
      count,
    )
    particles.name = 'flow'
    particles.userData.accent = true
    particles.frustumCulled = false
    particles.visible = false
    root.add(particles)
    const arrow = mesh(root, new T.ConeGeometry(r * 1.5, r * 4, 16), 0, 0, 0, '#82ffff', 'arrow')
    arrow.visible = false
    return root
  }
  if (isTank(o)) {
    const h = l.height,
      w = l.radius,
      shape = (height: number) => (l.shape === 'Box' ? box(2 * w, height, 2 * w) : cyl(w, height))
    mesh(root, shape(h), 0, h / 2, 0, steel, 'tank').userData.glass = true
    const water = mesh(root, shape(1), 0, 0, 0, '#258deb', 'water')
    water.scale.set(0.96, Math.max(0.0001, h * Math.min(1, o.equipment.initial / capacity(o))), 0.96)
    water.position.y = water.scale.y / 2
    for (const y of [0, h]) mesh(root, shape(0.075), 0, y, 0, dark)
    for (let i = 0; i <= 10; i++)
      mesh(root, box(i % 5 ? 0.08 : 0.15, 0.016, 0.016), 0, (h * i) / 10, w + 0.01, steel)
  } else if (has(pumps, k) || k.endsWith('Compressor') || k === 'Hydraulic Motor') {
    mesh(root, box(1, 0.12, 0.8), 0, -0.46, 0, dark)
    mesh(root, disk(0.4, 0.55), 0, 0, 0)
    mesh(root, disk(0.34, 0.065), 0, 0, 0.3, steel)
    const rotor = new T.Group()
    rotor.name = 'wheel'
    root.add(rotor)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      mesh(
        rotor,
        box(0.24, 0.044, 0.04),
        0.16 * Math.cos(a),
        0.16 * Math.sin(a),
        0.36,
        i ? dark : amber,
      ).rotation.z = a
    }
    for (let i = 0; i < 5; i++) mesh(root, disk(0.34, 0.04), 0, 0, -0.3 - i * 0.07, steel)
  } else if (isCylinder(o)) {
    tube(0, 0.94, 0.21, dark)
    for (const x of [-0.47, 0.47]) tube(x, 0.1, 0.245, steel)
    const rod = new T.Group()
    rod.name = 'piston'
    root.add(rod)
    mesh(rod, cyl(0.089, 0.78).rotateZ(Math.PI / 2), 0.48, 0, 0, steel)
    mesh(rod, box(0.11, 0.47, 0.47), 0.88, 0, 0, amber)
  } else if (has(valves, k)) {
    for (const sign of [-1, 1])
      mesh(root, cyl(0.19, 0.06, 0.25).rotateZ((sign * Math.PI) / 2), sign * 0.13, 0, 0, steel)
    mesh(root, ball(0.12), 0, 0, 0, amber)
    mesh(root, cyl(0.035, 0.36), 0, 0.21, 0, dark)
    mesh(root, box(0.5, 0.065, 0.09), 0, 0.4, 0, '#fb863a', 'handle')
  } else if (k === 'Pressure Gauge' || k === 'Flow Meter') {
    mesh(root, disk(0.24, 0.12), 0, 0.18, 0, steel)
    mesh(root, disk(0.2, 0.04), 0, 0.18, 0.065, dark)
    mesh(root, box(0.025, 0.17, 0.02), 0, 0.23, 0.1, amber, 'needle')
  } else if (k.includes('Filter') || k === 'Heat Exchanger') {
    tube(0, 0.75, 0.24, steel)
    for (let i = 0; i < 6; i++) tube(-0.3 + i * 0.12, 0.045, 0.26, dark)
  } else if (k === 'Reducer' || k === 'Expander') {
    mesh(
      root,
      cyl(r, 0.52, Math.max(0.055, l.outDiameter / 2 + l.wall)).rotateZ(Math.PI / 2),
      0,
      0,
      0,
      steel,
    )
  } else if (['Source', 'Flow Source', 'Outlet', 'Pressure Boundary'].includes(k)) {
    const c = k === 'Outlet' ? '#ffad4b' : '#34e2b7'
    mesh(root, box(0.42, 0.45, 0.45), 0, 0, 0, dark)
    tube(0, 0.28, 0.255, c)
    for (const x of [-0.19, 0.19]) tube(x, 0.07, 0.29, steel)
  } else {
    mesh(root, ball(r * 1.8), 0, 0, 0, steel)
    if (k.includes('Joint') || k.includes('Elbow')) {
      const angle = k === 'Elbow 45°' ? Math.PI / 4 : Math.PI / 2
      mesh(root, cyl(r, 0.3).rotateZ(Math.PI / 2), -0.15, 0, 0, steel)
      mesh(
        root,
        cyl(r, 0.3).rotateZ(angle - Math.PI / 2),
        0.15 * Math.cos(angle),
        0.15 * Math.sin(angle),
        0,
        steel,
      )
      if (k.includes('Joint'))
        mesh(
          root,
          cyl(r, k.startsWith('Cross') ? 0.6 : 0.3).rotateX(Math.PI / 2),
          0,
          0,
          k.startsWith('Cross') ? 0 : 0.15,
          steel,
        )
    }
    if (k === 'Flange') tube(0, 0.09, r * 2.2, steel)
  }
  for (const side of [-1, 1]) {
    if (
      (side === -1 && ['Source', 'Flow Source'].includes(k)) ||
      (side === 1 && ['Outlet', 'Pipe Cap'].includes(k))
    )
      continue
    const linked = [...objects.values()].some(
      (v) => v.line && (side === 1 ? v.line.from : v.line.to) === o.id,
    )
    tube(side * 0.28, 0.08, r * 1.45, linked ? steel : '#ff8050')
  }
  if (l.sensors.length) mesh(root, box(0.14, 0.15, 0.12), 0, 0.32, 0.12, '#50e6b3')
  return root
}
export function renderFluid(
  engine: FluidEngine,
  nodes: Map<string, T.Object3D>,
  items: Item[],
  f: Fluid,
  clock: number,
  ready: boolean,
) {
  const mat = new T.Matrix4(),
    color = colors[media.indexOf(f.medium)]
  for (const o of items) {
    if (!o.line) continue
    const root = nodes.get(o.id)
    if (!root || !root.visible) continue
    const v = ready ? undefined : engine.reading(o.id),
      p = o.line,
      m = f.mode
    if (isPipe(o)) {
      const path = root.userData.path as T.CurvePath<T.Vector3>,
        L = path.getLength()
      const particles = root.getObjectByName('flow') as T.InstancedMesh,
        arrow = root.getObjectByName('arrow')!
      const value =
        m === 'Velocity'
          ? Math.abs(v?.v ?? 0) / 10
          : m === 'Pressure'
            ? (v?.pin ?? 0) / 500000
            : f.temp / 120
      const map = ['Velocity', 'Pressure', 'Temperature'].includes(m)
      const tint =
        map && v
          ? new T.Color().setHSL(0.63 * (1 - Math.max(0, Math.min(1, value))), 0.88, 0.55)
          : new T.Color(v ? color : '#85a8c4')
      for (const c of root.children)
        if (c.name === 'pipe' && c instanceof T.Mesh) {
          const material = c.material as T.MeshStandardMaterial
          material.color.copy(tint)
          material.opacity =
            (map ? 0.96 : m === 'Transparent' ? 0.14 : m === 'Streamline' ? 0.24 : 0.44) * o.opacity
          if (m === 'Cutaway' && !material.clippingPlanes)
            material.clippingPlanes = [new T.Plane(new T.Vector3(0, -1, 0), o.position[1])]
          if (m !== 'Cutaway') material.clippingPlanes = null
        }
      particles.visible = !!v && L > 0 && !map && m !== 'Arrows'
      arrow.visible = !!v && Math.abs(v.v) > 1e-8 && L > 0 && m !== 'Transparent'
      if (!v || !L) continue
      if (particles.visible) {
        for (let i = 0; i < particles.count; i++) {
          const u = ((engine.distance.get(o.id) ?? 0) / L + i / particles.count) % 1
          const point = path.getPoint(u < 0 ? u + 1 : u)
          if (m === 'Streamline') mat.makeScale(0.55, 0.55, 0.55)
          else mat.identity()
          particles.setMatrixAt(i, mat.setPosition(point))
        }
        particles.instanceMatrix.needsUpdate = true
      }
      if (arrow.visible) {
        arrow.position.copy(path.getPoint(0.5))
        arrow.quaternion.setFromUnitVectors(axis, path.getTangent(0.5).multiplyScalar(Math.sign(v.v)))
      }
    } else {
      const water = root.getObjectByName('water') as T.Mesh | undefined
      if (water) {
        water.visible = o.kind !== 'Air Receiver'
        water.scale.y = Math.max(
          0.0001,
          p.height *
            Math.min(
              1,
              (ready ? o.equipment.initial : (engine.state.volume.get(o.id) ?? o.equipment.initial)) /
                capacity(o as Part),
            ),
        )
        water.position.y = water.scale.y / 2
        ;(water.material as T.MeshStandardMaterial).color.set(color)
      }
      const piston = root.getObjectByName('piston')
      if (piston) piston.position.x = ready ? 0 : ((engine.state.stroke.get(o.id) ?? 0) / p.stroke) * 0.7
      const handle = root.getObjectByName('handle')
      if (handle) handle.rotation.y = ((1 - (v?.u ?? p.opening / 100)) * Math.PI) / 2
      const wheel = root.getObjectByName('wheel')
      if (wheel)
        wheel.rotation.z = !v
          ? 0
          : o.kind === 'Hydraulic Motor'
            ? (engine.distance.get(o.id) ?? 0)
            : v.closed
              ? 0
              : (clock * v.speed * Math.PI) / 30
      const needle = root.getObjectByName('needle')
      if (needle) needle.rotation.z = v ? -v.pin / 250000 : 0
    }
  }
}
