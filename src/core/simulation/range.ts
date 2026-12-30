import { Ray, Box3, Vector3 } from 'three'
export function scan(
  origin: Vector3,
  yaw: number,
  fov: number,
  range: number,
  noise: number,
  boxes: Box3[],
  count = 31,
) {
  const hit = new Vector3(),
    ray = new Ray(origin)
  return Array.from({ length: count }, (_, i) => {
    const a = yaw + (i / (count - 1) - 0.5) * fov
    ray.direction.set(Math.cos(a), 0, -Math.sin(a))
    let d = range
    for (const box of boxes) if (ray.intersectBox(box, hit)) d = Math.min(d, hit.distanceTo(origin))
    return Math.min(range, Math.max(0, d + (Math.random() - 0.5) * 2 * noise))
  })
}
