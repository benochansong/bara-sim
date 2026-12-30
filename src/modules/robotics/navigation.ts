import { Box3, Vector3 as Vec } from 'three'
export function drive(l: number, r: number, radius: number, track: number) {
  return { v: ((l + r) * radius) / 2, w: ((r - l) * radius) / track }
}
export function route(start: Vec, end: Vec, boxes: Box3[]) {
  const clear = (v: Vec) => !boxes.some((b) => b.distanceToPoint(v) < 0.52)
  if (!clear(start) || !clear(end)) throw Error('Blocked')
  const queue = [{ p: start, cost: 0, path: [start], score: 0 }],
    seen = new Set<string>()
  while (queue.length && seen.size < 5000) {
    queue.sort((a, b) => b.score - a.score)
    const { p, cost, path } = queue.pop()!,
      key = p
        .toArray()
        .map((x) => Math.round(x * 4))
        .join()
    if (seen.has(key)) continue
    seen.add(key)
    if (p.distanceTo(end) < 0.26) return [...path, end]
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const v = p.clone().add(new Vec(x * 0.25, 0, z * 0.25))
      if (clear(v) && clear(v.clone().lerp(p, 0.5)))
        queue.push({
          p: v,
          cost: cost + 0.25,
          path: [...path, v],
          score: cost + 0.25 + v.distanceTo(end),
        })
    }
  }
  throw Error('No path')
}
