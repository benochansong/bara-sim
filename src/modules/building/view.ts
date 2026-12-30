import * as T from 'three'
import { mesh, box, cyl, dark, steel, ball } from '../../core/rendering/parts'
import type { Item } from '../../core/project/model'
import { rooms, walls, water, ducts, dc, has, type Climate } from './catalog'
import type { Element } from './engine'
export function buildingModel(o: Item) {
  const n = new T.Group(),
    k = o.kind
  if (o.building?.vertices.length) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(o.building.vertices, 3))
    g.computeVertexNormals()
    mesh(n, g)
  } else if (has(rooms, k)) {
    mesh(n, box(1, 0.018, 1), 0, -0.485, 0, undefined, 'heat')
    n.add(
      new T.LineSegments(
        new T.EdgesGeometry(box(1, 1, 1)),
        new T.LineBasicMaterial({ color: '#529ac2', transparent: true, opacity: 0.55 }),
      ),
    )
  } else if (k === 'Stair')
    for (let i = 0; i < 8; i++) mesh(n, box(0.125, (i + 1) / 8, 1), -0.4375 + i / 8, (i + 1) / 16 - 0.5)
  else if (has(walls, k)) mesh(n, box(1, 1, 1))
  else if (has(ducts, k) || k.endsWith('Pipe')) {
    mesh(
      n,
      k.startsWith('Circular') || k.endsWith('Pipe')
        ? cyl(0.45, 1).rotateZ(Math.PI / 2)
        : box(1, 0.9, 0.9),
    )
    mesh(n, ball(0.14), 0, 0.5, 0, '#58ffff', 'pulse')
  } else if (k.includes('Rack') || k === 'Server') {
    mesh(n, box(1, 1, 1), 0, 0, 0, undefined, 'heat')
    for (let i = 0; i < 12; i++) {
      mesh(n, box(0.88, 0.058, 0.04), 0, i * 0.077 - 0.43, 0.5, dark)
      mesh(n, box(0.054, 0.012, 0.02), 0.32, i * 0.077 - 0.43, 0.53, '#55e2ab')
    }
  } else {
    mesh(n, box(1, 0.94, 1), 0, 0, 0, undefined, 'heat')
    for (const x of [-0.5, 0.5]) mesh(n, cyl(0.095, 0.18).rotateZ(Math.PI / 2), x, 0, 0, steel)
    for (let i = 0; i < 6; i++) mesh(n, box(0.7, 0.04, 0.05), 0, i * 0.1 - 0.25, 0.5, dark)
    mesh(n, cyl(0.34, 0.045), 0, 0.49, 0, dark)
    const fan = mesh(n, box(0.58, 0.045, 0.095), 0, 0.53, 0, steel, 'impeller')
    mesh(fan, box(0.095, 0.045, 0.58), 0, 0, 0, steel)
  }
  return n
}
export function paint(
  o: Element,
  n: T.Object3D | undefined,
  row: Record<string, number> | undefined,
  mode: Climate['view'],
  time: number,
) {
  if (!n) return
  const room = has(rooms, o.kind),
    wall = has(walls, o.kind)
  n.position.y = o.position[1] + (mode === 'Exploded' ? (o.building.floor - 1) * 3 : 0)
  n.visible =
    o.visible &&
    !(mode === 'Section' && (['Ceiling', 'Roof'].includes(o.kind) || o.position[2] > 1)) &&
    !(mode === 'Zone' && !room) &&
    !(mode === 'HVAC' && wall) &&
    !(mode === 'Plumbing' && !room && !has(water, o.kind)) &&
    !(mode === 'Electrical' && !room && !has(dc, o.kind))
  const m = n.getObjectByName('heat') as T.Mesh<T.BoxGeometry, T.MeshStandardMaterial>
  if (m) {
    const v =
      mode === 'Humidity'
        ? row?.['RH %']
        : mode === 'Energy'
          ? (row?.['Zone kW'] ?? row?.['IT kW'])
          : mode === 'Temperature'
            ? (row?.['Indoor °C'] ?? row?.['Rack °C ≈'])
            : undefined
    if (v !== undefined)
      m.material.color.setHSL(
        0.63 * (1 - T.MathUtils.clamp(mode === 'Temperature' ? (v - 15) / 25 : v / 100, 0, 1)),
        0.73,
        0.49,
      )
    else
      m.material.color.set(
        o.building.fault !== 'None' ? '#fa443e' : mode === 'Status' && row?.On ? '#42dcab' : o.color,
      )
  }
  if (wall && n.children[0] instanceof T.Mesh) {
    const material = n.children[0].material
    material.transparent = true
    material.opacity = mode === 'Transparent' ? 0.1 : o.opacity
  }
  const fan = n.getObjectByName('impeller')
  if (fan && row?.On) fan.rotation.y = time * 0.02 * o.building.fan
  const pulse = n.getObjectByName('pulse')
  if (pulse) {
    const speed = row?.['Velocity m/s'] ?? row?.['Water L/s'] ?? 0
    pulse.visible = speed > 0
    pulse.position.x = ((time * 0.001 * speed) % 1) - 0.5
  }
}
