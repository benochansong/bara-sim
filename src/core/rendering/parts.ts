import * as T from 'three'
export function mesh(
  root: T.Object3D,
  g: T.BufferGeometry,
  x = 0,
  y = 0,
  z = 0,
  color?: string,
  name = '',
) {
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ color: color ?? '#82b8d8', side: T.DoubleSide }))
  m.userData.accent = !!color
  m.position.set(x, y, z)
  m.name = name
  root.add(m)
  return m
}
export const steel = '#94aabd',
  dark = '#293b52',
  amber = '#f7a632'
export const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d)
export const cyl = (r: number, h: number, r2 = r) => new T.CylinderGeometry(r, r2, h, 40)
export const disk = (r: number, h: number) => cyl(r, h).rotateX(Math.PI / 2)
export const ball = (r: number) => new T.SphereGeometry(r, 20, 14)
export function ring(inner: number, outer: number, width: number) {
  const shape = new T.Shape()
  shape.absarc(0, 0, outer, 0, 2 * Math.PI, false)
  const hole = new T.Path()
  hole.absarc(0, 0, inner, 0, 2 * Math.PI, true)
  shape.holes.push(hole)
  return new T.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 48,
  }).translate(0, 0, -width / 2)
}
export function rod(n: T.Object3D, a: T.Vector3, b: T.Vector3) {
  n.position.copy(a).lerp(b, 0.5)
  n.scale.x = a.distanceTo(b)
  n.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), b.clone().sub(a).normalize())
}
