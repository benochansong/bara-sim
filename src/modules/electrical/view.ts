import * as T from 'three'
import { mechanical } from '../mechanical/models'
import { mesh, box, cyl, steel, dark, amber } from '../../core/rendering/parts'
import { has, relays, protection, switches, sources } from './catalog'
import type { Component } from './circuit'
import type { Automation } from './automation'
import type { Item } from '../../core/project/model'
export function electricModel(o: Component) {
  const k = o.kind,
    n = new T.Group()
  if (k === 'Electric Motor') return mechanical({ ...o, kind: 'AC Motor' })
  if (k === 'Control Cabinet') {
    mesh(n, box(3, 4, 0.13), 0, 0, -0.55, steel)
    for (const s of [-1, 1]) {
      mesh(n, box(0.08, 4, 1), s * 1.5, 0, 0, dark)
      mesh(n, box(3, 0.08, 1), 0, 2 * s, 0, dark)
    }
    const door = new T.Group()
    door.position.set(-1.5, 0, 0.55)
    door.rotation.y = o.electric.door ? -1.8 : 0
    n.add(door)
    mesh(door, box(3, 4, 0.08), 1.5, 0, 0, steel)
    mesh(door, box(0.1, 0.44, 0.1), 2.7, 0, 0.08, dark)
    return n
  }
  if (k === 'DIN Rail' || k === 'Cable Duct') {
    mesh(n, box(2.7, 0.2, 0.13), 0, 0, 0, steel)
    for (let i = -6; i <= 6; i++) mesh(n, box(0.08, 0.12, 0.03), 0.2 * i, 0, 0.066, dark)
    return n
  }
  if (k === 'Ground Terminal') {
    mesh(n, box(0.5, 0.27, 0.38), 0, 0, 0, '#32ae74')
  } else if (k === 'Linear Actuator') {
    mesh(n, box(1, 0.35, 0.35))
    mesh(n, box(0.78, 0.14, 0.14), 0.54, 0, 0, steel)
  } else {
    const coil = has(relays, k)
    mesh(n, box(0.72, 0.96, 0.48), 0, 0, 0, k === 'PLC' ? dark : steel).userData.glass = coil
    if (coil) {
      for (let i = 0; i < 10; i++) mesh(n, cyl(0.15, 0.035), 0, i * 0.04 - 0.21, 0, '#c46a32')
      mesh(n, box(0.44, 0.1, 0.2), 0, 0.2, 0.05, dark, 'armature')
    } else mesh(n, box(0.64, 0.48, 0.09), 0, 0, 0.28, dark)
    if (has(protection, k) || has(switches, k))
      mesh(n, box(0.24, 0.19, 0.16), 0, 0, 0.39, k.includes('Emergency') ? '#ef3548' : amber, 'toggle')
    if (k === 'PLC' || has(sources, k))
      for (let j = 0; j < 7; j++) mesh(n, box(0.03, 0.22, 0.04), j * 0.066 - 0.24, 0, 0.34, steel)
    mesh(
      n,
      cyl(k.includes('Lamp') ? 0.17 : 0.052, 0.05).rotateX(Math.PI / 2),
      0.16,
      0.16,
      0.35,
      '#687987',
      'signal',
    )
  }
  for (const y of [-0.37, 0.37])
    for (const x of [-0.2, 0.2]) mesh(n, cyl(0.053, 0.055).rotateX(Math.PI / 2), x, y, 0.26, '#d0ad65')
  return n
}
export function displayElectrical(
  objects: Item[],
  nodes: Map<string, T.Object3D>,
  engine: Automation,
  ready: boolean,
) {
  for (const o of objects) {
    if (!o.electric) continue
    const n = nodes.get(o.id)
    if (!n) continue
    const live = engine.effective?.objects.find((x) => x.id === o.id)
    if (!ready && live && live.position !== o.position) n.position.fromArray(live.position)
    const signal = n.getObjectByName('signal') as T.Mesh | undefined,
      arm = n.getObjectByName('armature'),
      lever = n.getObjectByName('toggle')
    const on =
      !ready &&
      !engine.stopLatch &&
      (engine.result?.readings.get(o.id)?.active ||
        engine.coils.has(o.id) ||
        (o.kind === 'Indicator Lamp' && live?.equipment.enabled) ||
        (o.kind === 'PLC' && engine.plc.scans))
    if (signal)
      (signal.material as T.MeshStandardMaterial).color.set(
        engine.trips.has(o.id) ? '#ff3135' : on ? '#30ff97' : '#485767',
      )
    if (arm) arm.position.y = on ? 0.18 : 0.3
    if (lever) lever.rotation.x = on ? -0.4 : 0.4
  }
}
