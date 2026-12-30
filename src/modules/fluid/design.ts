import { Vector3, Euler, MathUtils, CatmullRomCurve3 } from 'three'
import { make, type Item, type V } from '../../core/project/model'
import { line, has, pipes, tanks, type Line, type Kind } from './catalog'
export type Part = Item & { line: Line }
export const isPart = (o: Item): o is Part => !!o.line
export const isPipe = (o: Item) => has(pipes, o.kind)
export const isTank = (o: Item) => has(tanks, o.kind)
export const isCylinder = (o: Item) => o.kind.endsWith(' Cylinder')
export function part(kind: Kind, position: V, overrides: Partial<Line> = {}): Part {
  const o = make(kind, position)
  o.line = line.parse({
    pressure: kind === 'Source' ? 100 : 0,
    path: kind === 'Flexible Pipe' ? 'Curved' : 'Straight',
    k: kind.includes('Filter')
      ? 4
      : kind === 'Flow Restriction'
        ? 15
        : kind.startsWith('Elbow')
          ? 0.8
          : kind === 'Heat Exchanger'
            ? 6
            : kind === 'Tee Joint'
              ? 1
              : 0,
    ...overrides,
  })
  o.equipment.inlet = o.equipment.outlet = 0
  o.equipment.initial = 500
  return o as Part
}
export function compatible(a: Part, b: Part, d: number) {
  if (
    a === b ||
    a.id === b.id ||
    isPipe(a) ||
    isPipe(b) ||
    ['Outlet', 'Pipe Cap'].includes(a.kind) ||
    ['Source', 'Flow Source'].includes(b.kind)
  )
    return 'Direction'
  if (Math.abs(outlet(a) - d) > 1e-6 || Math.abs(b.line.diameter - d) > 1e-6) return 'Diameter'
  return ''
}
export const outlet = (o: Part) =>
  ['Reducer', 'Expander'].includes(o.kind) ? o.line.outDiameter : o.line.diameter
export function connect(
  a: Part,
  b: Part,
  path: Line['path'] = 'Straight',
  kind: Kind = 'Straight Pipe',
) {
  const error = compatible(a, b, outlet(a))
  if (error) throw Error(error)
  const o = part(kind, a.position, { from: a.id, to: b.id, diameter: outlet(a), path })
  if (path === 'Multi-point') o.line.points = [[a.position[0], b.position[1] + 0.6, b.position[2]]]
  return o
}
export function route(o: Part, index: Map<string, Part>) {
  const p = o.line,
    a = index.get(p.from),
    b = index.get(p.to),
    start = new Vector3(...(a?.position ?? o.position)),
    end = b
      ? new Vector3(...b.position)
      : new Vector3(p.path === 'Vertical' ? 0 : p.length, p.path === 'Vertical' ? p.length : 0, 0)
          .applyEuler(new Euler(...(o.rotation.map(MathUtils.degToRad) as V)))
          .add(start)
  const points = [start]
  if (p.path === 'Orthogonal')
    points.push(new Vector3(end.x, start.y, start.z), new Vector3(end.x, end.y, start.z))
  if (p.path === 'Multi-point') points.push(...p.points.map((v) => new Vector3(...v)))
  if (p.path === 'Curved')
    points.push(
      start
        .clone()
        .lerp(end, 0.5)
        .add(new Vector3(0, 0.35, 0.45)),
    )
  points.push(end)
  const clean = points.filter((v, i) => !i || v.distanceTo(points[i - 1]) > 1e-6)
  if (clean.length < 2) return [start, end]
  return p.path === 'Curved' ? new CatmullRomCurve3(clean).getPoints(32) : clean
}
export const length = (points: Vector3[]) =>
  points.reduce((l, x, i) => l + (i ? x.distanceTo(points[i - 1]) : 0), 0)
export function geometryError(o: Part, index: Map<string, Part>) {
  const a = index.get(o.line.from),
    b = index.get(o.line.to)
  if (!a || !b) return 'Disconnected'
  if (
    o.line.path === 'Vertical' &&
    Math.abs(a.position[0] - b.position[0]) + Math.abs(a.position[2] - b.position[2]) > 1e-6
  )
    return 'Vertical'
  return compatible(a, b, o.line.diameter) || (length(route(o, index)) < 0.001 ? 'Length' : '')
}
export const tankArea = (o: Part) => (o.line.shape === 'Box' ? 4 : Math.PI) * o.line.radius ** 2
export const capacity = (o: Part) => tankArea(o) * o.line.height * 1000
