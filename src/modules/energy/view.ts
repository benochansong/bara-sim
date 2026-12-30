import { Group, InstancedMesh, Object3D, MeshStandardMaterial } from 'three'
import { box, cyl, mesh, steel, dark } from '../../core/rendering/parts'
import type { Item } from '../../core/project/model'
const blue = '#1c5595',
  cyan = '#4ce4cc',
  white = '#e6f1fb',
  gold = '#ffc45f'
export function energyModel(o: Item) {
  const u = o.power!,
    n = new Group()
  switch (u.role) {
    case 'PV': {
      const size = Math.min(100, u.count),
        cols = Math.ceil(Math.sqrt(size)),
        rows = Math.ceil(size / cols)
      const a = new InstancedMesh(
        box(1, 0.055, 1.85),
        new MeshStandardMaterial({ color: blue, metalness: 0.25, roughness: 0.38 }),
        size,
      )
      a.name = 'array'
      a.userData.accent = true
      n.add(a)
      const frame = new Object3D()
      for (let j = 0; j < size; j++) {
        const x = ((j % cols) - cols / 2 + 0.5) * 1.12,
          z = (Math.floor(j / cols) - rows / 2 + 0.5) * (1.95 + Math.min(3, u.spacingM))
        frame.position.set(x, 1.25, z)
        frame.rotation.set((u.tilt * Math.PI) / 180, Math.PI - (u.azimuth * Math.PI) / 180, 0, 'YXZ')
        frame.updateMatrix()
        a.setMatrixAt(j, frame.matrix)
      }
      for (let i = 0; i < rows; i++) {
        const z = (i - rows / 2 + 0.5) * (1.95 + Math.min(3, u.spacingM))
        mesh(n, box(cols * 1.12, 0.1, 0.14), 0, 1.16, z, steel)
        for (const x of [-0.35, 0.35]) mesh(n, cyl(0.045, 1.16), x * cols, 0.58, z, dark)
      }
      break
    }
    case 'Wind': {
      mesh(n, cyl(0.38, u.hubM, 0.72), 0, u.hubM / 2, 0, white)
      const yaw = new Group()
      yaw.name = 'yaw'
      n.add(yaw)
      yaw.position.y = u.hubM
      mesh(yaw, box(1.4, 1.4, 3), 0, 0, -0.45, steel)
      const rotor = new Group()
      rotor.name = 'windHub'
      yaw.add(rotor)
      rotor.position.z = 1.3
      mesh(rotor, cyl(0.8, 0.9), 0, 0, 0, cyan).rotation.x = Math.PI / 2
      for (let j = 0; j < u.blades; j++) {
        const b = new Group()
        rotor.add(b)
        b.rotation.z = (j * 2 * Math.PI) / u.blades
        mesh(b, cyl(0.075, u.diameterM / 2, 0.48), 0, u.diameterM / 4, 0, white).scale.z = 0.3
      }
      break
    }
    case 'Bus':
    case 'Utility':
      for (const x of [-1, 1]) mesh(n, cyl(0.09, 6), x, 3, 0, steel)
      for (let i = 0; i < 3; i++) mesh(n, box(3.2, 0.12, 0.16), 0, 4 + i, 0, gold)
      break
    case 'Battery':
    case 'Hydrogen':
      mesh(n, box(5, 2.6, 2.4), 0, 1.3, 0, white)
      for (let i = 0; i < 9; i++) mesh(n, box(0.32, 2.3, 2.5), i * 0.52 - 2.08, 1.3, 0, steel)
      mesh(n, box(4, 0.4, 0.15), 0, 1.4, 1.3, cyan, 'level')
      break
    case 'Thermal':
    case 'Hydro':
    case 'Pump':
      for (const k of [-1, 1])
        mesh(n, cyl(1.4, 5, 1.8), 2 * k, 2.5, 0, u.role === 'Thermal' ? steel : blue)
      mesh(n, box(5, 0.4, 0.45), 0, 2, 1.3, gold)
      break
    default:
      mesh(n, box(5, 4, 5), 0, 2, 0, dark)
      for (let i = 0; i < 3; i++)
        for (const z of [-2.51, 2.51]) mesh(n, box(4.6, 0.5, 0.04), 0, i + 1, z, i === 1 ? cyan : steel)
      mesh(n, box(5.2, 0.22, 5.2), 0, 4, 0, white)
  }
  return n
}
export function animate(
  o: Item,
  n: Object3D | undefined,
  v: Record<string, number> | undefined,
  t: number,
  direction: number,
) {
  if (!n || !v) return
  const hub = n.getObjectByName('windHub'),
    bar = n.getObjectByName('level'),
    a = n.getObjectByName('array')
  if (hub) {
    hub.parent!.rotation.y = (direction * Math.PI) / 180
    if (v['Generation kW']) hub.rotation.z = t * 3600
  }
  if (bar) bar.scale.x = v['SOC %'] / 100
  if (a instanceof InstancedMesh && o.power?.tracking !== 'Fixed' && v.poa > 0) {
    const temp = new Object3D()
    for (let i = 0; i < a.count; i++) {
      a.getMatrixAt(i, temp.matrix)
      temp.position.setFromMatrixPosition(temp.matrix)
      temp.rotation.set(v.tilt, Math.PI - v.az, 0, 'YXZ')
      temp.updateMatrix()
      a.setMatrixAt(i, temp.matrix)
    }
    a.instanceMatrix.needsUpdate = true
  }
}
