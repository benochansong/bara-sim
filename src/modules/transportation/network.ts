import { Vector3 as Vec, QuadraticBezierCurve3 } from 'three'
import type { Item } from '../../core/project/model'
import type { NodeConfig, Road, Mobility } from './catalog'
import { mps, clamp } from './dynamics'
export type Junction = Item & { transit: { node: NodeConfig } }
export type Link = Item & { transit: { road: Road } }
export const isNode = (o: Item): o is Junction => !!o.transit?.node
export const isLink = (o: Item): o is Link => !!o.transit?.road
export type Edge = {
  o: Link
  from: Junction
  to: Junction
  curve: QuadraticBezierCurve3
  reverse: boolean
  length: number
  axis: number
}
export function segment(o: Link, index: Map<string, Item>, reverse = false): Edge | undefined {
  const r = o.transit.road,
    from = index.get(reverse ? r.to : r.from),
    to = index.get(reverse ? r.from : r.to)
  if (!from || !to || !isNode(from) || !isNode(to) || from === to) return
  const a = new Vec(...from.position),
    b = new Vec(...to.position),
    delta = b.clone().sub(a)
  if (Math.hypot(delta.x, delta.z) < 1 || Math.abs(delta.y) > Math.hypot(delta.x, delta.z)) return
  const middle = a
    .clone()
    .lerp(b, 0.5)
    .addScaledVector(new Vec(-delta.z, 0, delta.x).normalize(), r.curve * (reverse ? -2 : 2))
  const curve = new QuadraticBezierCurve3(a, middle, b),
    dir = curve.getTangent(1)
  return {
    o,
    from,
    to,
    curve,
    reverse,
    length: curve.getLength(),
    axis: Math.abs(dir.x) >= Math.abs(dir.z) ? 0 : 1,
  }
}
export function offset(e: Edge, lane: number) {
  const r = e.o.transit.road
  return (
    r.laneWidth *
    (r.oneWay
      ? Math.min(lane, r.lanes) - (r.lanes + 1) / 2
      : r.lanes === 1
        ? 0
        : Math.min(lane, Math.floor(r.lanes / 2)) - 0.5)
  )
}
export function point(e: Edge, d: number, lane = 1) {
  const t = clamp(d / e.length, 0, 1),
    v = e.curve.getTangentAt(t)
  return e.curve.getPointAt(t).addScaledVector(new Vec(-v.z, 0, v.x).normalize(), offset(e, lane))
}
export function signal(n: NodeConfig, time: number, axis: number, plc?: number, extension = 0) {
  if (!n.signal) return 'Green'
  if (n.plc && !plc) return 'Red'
  const green = n.green + extension,
    period = green + n.yellow + n.clear,
    t = (time + n.phase) % (2 * period)
  if (Math.floor(t / period) !== axis) return 'Red'
  return t % period < green ? 'Green' : t % period < green + n.yellow ? 'Yellow' : 'Red'
}
export class Network {
  nodes = new Map<string, Junction>()
  out = new Map<string, Edge[]>()
  edges: Edge[] = []
  errors: string[] = []
  cache = new Map<string, Edge[]>()
  delay = new Map<string, number>()
  constructor(objects: Item[]) {
    const index = new Map(objects.map((o) => [o.id, o]))
    for (const o of objects.filter(isNode)) this.nodes.set(o.id, o)
    for (const o of objects.filter(isLink)) {
      const r = o.transit.road
      if (r.closed) continue
      for (const rev of r.oneWay ? [false] : [false, true]) {
        const e = segment(o, index, rev)
        if (!e) {
          this.errors.push(o.name)
          break
        }
        this.edges.push(e)
        const k = e.from.id
        if (!this.out.has(k)) this.out.set(k, [])
        this.out.get(k)!.push(e)
      }
    }
  }
  weight(e: Edge, cost: Mobility['cost']) {
    return cost === 'Time'
      ? e.length / mps(e.o.transit.road.limit) + (this.delay.get(e.o.id) ?? 0)
      : e.length
  }
  route(start: string, end: string, cost: Mobility['cost'] = 'Distance') {
    if (!this.nodes.has(start) || !this.nodes.has(end)) return undefined
    if (start === end) return []
    const key = start + '|' + end + '|' + cost,
      hit = this.cache.get(key)
    if (hit) return hit
    const dist = new Map([[start, 0]]),
      prev = new Map<string, Edge>(),
      queue = [{ id: start, d: 0 }]
    while (queue.length) {
      queue.sort((a, b) => b.d - a.d)
      const { id, d } = queue.pop()!
      if (id === end) break
      if (d !== dist.get(id)) continue
      for (const e of this.out.get(id) ?? []) {
        const candidate = d + this.weight(e, cost),
          dest = e.to.id
        if (candidate < (dist.get(dest) ?? Infinity)) {
          dist.set(dest, candidate)
          prev.set(dest, e)
          queue.push({ id: dest, d: candidate })
        }
      }
    }
    if (!prev.has(end)) return
    const result: Edge[] = []
    for (let id = end; id !== start;) {
      const e = prev.get(id)!
      result.unshift(e)
      id = e.from.id
    }
    if (this.cache.size >= 2000) this.cache.clear()
    this.cache.set(key, result)
    return result
  }
  length(from: string, to: string, cost: Mobility['cost']) {
    return this.route(from, to, cost)?.reduce((s, e) => s + this.weight(e, cost), 0) ?? Infinity
  }
  order(from: string, stops: string[], cost: Mobility['cost']) {
    const list = stops.slice(0, 50),
      path: string[] = []
    let id = from
    while (list.length) {
      list.sort((a, b) => this.length(id, a, cost) - this.length(id, b, cost))
      const next = list.shift()!
      if (!Number.isFinite(this.length(id, next, cost))) return
      path.push(next)
      id = next
    }
    const length = (p: string[]) => p.reduce((s, x, i) => s + this.length(p[i - 1] ?? from, x, cost), 0)
    for (let i = 0; i + 1 < path.length; i++) {
      const test = path.slice()
      ;[test[i], test[i + 1]] = [test[i + 1], test[i]]
      if (length(test) < length(path)) path.splice(0, path.length, ...test)
    }
    return path
  }
}
