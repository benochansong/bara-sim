import { industrial } from '../../modules/industrial/models'
import { equipment } from '../../modules/industrial/catalog'
import { mechanical } from '../../modules/mechanical/models'
import { parts, includes } from '../../modules/mechanical/catalog'
import * as T from 'three'
import type { Item } from '../project/model'
export function geometry(o: Item) {
  switch (o.kind) {
    case 'Sphere':
      return new T.SphereGeometry(0.5, 36, 24)
    case 'Cylinder':
      return new T.CylinderGeometry(0.5, 0.5, 1, 40)
    case 'Cone':
      return new T.ConeGeometry(0.5, 1, 40)
    case 'Torus':
      return new T.TorusGeometry(0.45, 0.14, 16, 48)
    case 'Plane':
      return new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    case 'Capsule':
      return new T.CapsuleGeometry(0.35, 0.7, 12, 24)
    default:
      return new T.BoxGeometry()
  }
}
export function build(o: Item) {
  if (includes(equipment, o.kind)) return industrial(o)
  if (includes(parts, o.kind)) return mechanical(o)
  return new T.Mesh(geometry(o), new T.MeshStandardMaterial({ side: T.DoubleSide })) as T.Object3D
}
export function apply(node: T.Object3D, o: Item) {
  node.position.fromArray(o.position)
  node.rotation.set(...(o.rotation.map(T.MathUtils.degToRad) as [number, number, number]))
  node.scale.fromArray(o.scale)
  node.visible = o.visible
  node.traverse((child) => {
    if (child instanceof T.Mesh) {
      child.castShadow = child.receiveShadow = true
      const m = child.material as T.MeshStandardMaterial
      if (!child.userData.accent) m.color.set(o.color)
      m.roughness = o.roughness
      m.metalness = o.metalness
      m.transparent = !!child.userData.glass || o.opacity < 1
      m.opacity = child.userData.glass ? 0.32 * o.opacity : o.opacity
      m.depthWrite = !m.transparent
    }
  })
}
export function dispose(node: T.Object3D) {
  node.traverse((c) => {
    if (c instanceof T.Mesh || c instanceof T.Line || c instanceof T.Points) {
      if (c instanceof T.InstancedMesh) c.dispose()
      c.geometry.dispose()
      for (const m of [c.material].flat()) m.dispose()
    }
  })
  node.removeFromParent()
}
