import type { Flow } from './flow'
import type { Config } from './model'
import { multilinear } from '../numerical/data'
import { check, type M } from '../numerical/scalar'
export function integrateFaces(f: Flow, c: Config) {
  const {
    u,
    v,
    p,
    g: { s, dx, dy, mask, cells, U },
  } = f
  let px = 0,
    py = 0,
    tx = 0,
    ty = 0,
    moment = 0
  const ref = 0.5 * c.rho * U * U * c.diameter * c.depth
  for (const k of cells)
    for (const j of [1, -1, s, -s]) {
      if (
        mask[k + j] ||
        k + j < s ||
        k + j >= s * (c.ny + 1) ||
        (k + j) % s === 0 ||
        (k + j) % s === c.nx + 1
      )
        continue
      const nx = Math.abs(j) === 1 ? j : 0,
        ny = nx ? 0 : j / s,
        A = (nx ? dy : dx) * c.depth
      const x = ((k % s) - 0.5 + nx / 2) * dx - c.cx * c.L,
        y = (Math.floor(k / s) - 0.5 + ny / 2) * dy - c.cy * c.H
      const a = (p[k] + c.reference) * A * nx,
        b = (p[k] + c.reference) * A * ny
      const fx = nx ? 0 : (c.mu * A * (u[k] + u[k + 1])) / dy,
        fy = ny ? 0 : (c.mu * A * (v[k] + v[k + s])) / dx
      px += a
      py += b
      tx += fx
      ty += fy
      moment += x * (b + fy) - y * (a + fx)
    }

  return {
    px,
    py,
    tx,
    ty,
    moment,
    drag: px + tx,
    lift: py + ty,
    Cd: ref ? (px + tx) / ref : null,
    CL: ref ? (py + ty) / ref : null,
  }
}
export function output(f: Flow, c: Config) {
  const {
    u,
    v,
    p,
    scalar,
    g: { s, dx, dy, mask, cells, U },
  } = f
  const data = {
    u: [] as number[],
    v: [] as number[],
    speed: [] as number[],
    pressure: [] as number[],
    vorticity: [] as number[],
    scalar: [] as number[],
    Cp: [] as number[],
    mask: [] as number[],
  }
  const ux = (k: number) => (u[k] + u[k + 1]) / 2,
    vy = (k: number) => (v[k] + v[k + s]) / 2
  for (let j = 1; j <= c.ny; j++)
    for (let i = 1; i <= c.nx; i++) {
      const k = j * s + i,
        x = ux(k),
        y = vy(k)
      data.mask.push(mask[k])
      data.u.push(x)
      data.v.push(y)
      data.speed.push(Math.hypot(x, y))
      data.pressure.push(p[k] + c.reference)
      data.scalar.push(scalar[k])
      data.Cp.push(U ? p[k] / (0.5 * c.rho * U * U) : 0)
      const l = mask[k - 1] ? vy(k - 1) : i === 1 ? y : -y,
        r = mask[k + 1] ? vy(k + 1) : i === c.nx ? y : -y
      const top = mask[k + s] ? ux(k + s) : j === c.ny ? (f.g.lid ? 2 * U - x : c.slip ? x : -x) : -x,
        bottom = mask[k - s] ? ux(k - s) : j === 1 && c.slip ? x : -x
      data.vorticity.push((r - l) / (2 * dx) - (top - bottom) / (2 * dy))
    }
  const avg = cells.reduce((sum, k) => sum + Math.hypot(ux(k), vy(k)), 0) / cells.length
  return { data, avg }
}
export type Field = ReturnType<typeof output>['data']
export function trace(
  data: Field,
  nx: number,
  ny: number,
  X: number,
  Y: number,
  dx: number,
  dy: number,
  dt: number,
  steps: number,
  stream = true,
) {
  const points: M = []
  for (let n = 0; n < steps; n++) {
    if (X < 0 || Y < 0 || X >= nx || Y >= ny || !data.mask[Math.floor(Y) * nx + Math.floor(X)]) break
    points.push([X, Y])
    const x = Math.min(nx - 1, Math.max(0, X - 0.5)),
      y = Math.min(ny - 1, Math.max(0, Y - 0.5)),
      i = Math.min(nx - 2, Math.floor(x)),
      j = Math.min(ny - 2, Math.floor(y)),
      k = i + j * nx
    const sample = (a: number[]) =>
      multilinear([a[k], a[k + 1], a[k + nx], a[k + nx + 1]], [x - i, y - j])
    const u = sample(data.u) / dx,
      v = sample(data.v) / dy,
      h = Math.hypot(u, v)
    if (h < 1e-10) break
    const t = stream ? 0.24 / h : dt
    X += u * t
    Y += v * t
  }
  return points
}
export function wallSamples(data: Field, nx: number, ny: number) {
  check(data.pressure.length === nx * ny && data.mask.slice(-nx).every(Boolean), 'TOP WALL ONLY')
  return data.pressure.slice(-nx)
}
