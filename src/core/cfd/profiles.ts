import { type Config, validate } from './model'
import { CSR, type Entry } from '../numerical/sparse'
import { iterate } from '../numerical/iterative'
import { check, finite } from '../numerical/scalar'
import { pipeFlow, hydro } from '../../modules/fluid/calculations'
export function calculator(
  rho: number,
  v: number,
  D: number,
  mu: number,
  A: number,
  dp: number,
  h: number,
  sound: number,
  K: number,
  Cd: number,
  Cl: number,
) {
  check(Math.min(rho, D, mu, A, sound) > 0)
  const Q = A * v,
    dynamic = 0.5 * rho * v * v
  return {
    Q,
    mass: rho * Q,
    dynamic,
    hydro: hydro(rho, h),
    Re: (rho * Math.abs(v) * D) / mu,
    Mach: Math.abs(v) / sound,
    power: Q * dp,
    minor: K * dynamic,
    drag: Cd * dynamic * A,
    lift: Cl * dynamic * A,
  }
}
export function developed(c: Config) {
  validate(c)
  const round = c.example === 2 || c.example === 20,
    couette = c.example === 0,
    { rho, mu, L, H, depth, ny: n } = c,
    R = round ? H / 2 : H,
    h = R / n,
    G = couette ? 0 : c.gradient,
    wall = couette ? c.speed : 0
  const entries: Entry[] = [],
    rhs: number[] = []
  for (let j = 0; j < n; j++) {
    const l = round ? j * h : 1,
      r = round ? (j + 1) * h : 1,
      west = l * (j ? 1 : 2),
      east = r * (j === n - 1 ? 2 : 1)
    entries.push([j, j, west + east])
    if (j) entries.push([j, j - 1, -l])
    if (j + 1 < n) entries.push([j, j + 1, -r])
    rhs.push((G * h * h * (l + r)) / (2 * mu) + (j === n - 1 ? east * wall : 0))
  }
  const A = new CSR(n, n, entries),
    result = iterate(A, rhs, 'CG', { positive: true, pre: true, abs: 1e-12, rel: 1e-11, max: c.max })
  check(result.status === 'CONVERGED', 'PROFILE NOT CONVERGED')
  const rows = result.solution.map((u, j) => {
    const y = (j + 0.5) * h,
      exact = round ? (G * (R * R - y * y)) / (4 * mu) : (wall * y) / H + (G * y * (H - y)) / (2 * mu)
    return { y, u, exact, error: Math.abs(u - exact) }
  })
  const average = rows.reduce((s, r) => s + (r.u * (round ? (2 * r.y) / R : 1)) / n, 0),
    area = round ? Math.PI * R * R : H * depth,
    flow = average * area
  const reference = round ? (G * R * R) / (8 * mu) : wall / 2 + (G * H * H) / (12 * mu)
  const Re = finite((rho * average * H) / mu)
  return {
    round,
    rows,
    wall,
    average,
    maximum: Math.max(wall, ...result.solution),
    reference,
    Re,
    flow,
    drop: L * G,
    wallShear: (mu * (wall - result.solution[n - 1]) * 2) / h,
    error: Math.max(...rows.map((r) => r.error)),
    residual: result.residual,
    iterations: result.iterations,
    bytes: A.bytes,
    network: round ? pipeFlow(flow, H, L, 0, 0, rho, mu).major : undefined,
    warning: round && Re > 2000 ? 'FORMULA ONLY · LAMINAR RANGE UNCERTAIN' : '',
  }
}
export const pipeReference = (R: number, L: number, dp: number, mu: number, rho: number) => {
  check(Math.min(R, L, mu, rho) > 0)
  const avg = (R * R * dp) / (8 * mu * L)
  return { Q: avg * Math.PI * R * R, avg, peak: 2 * avg, Re: (rho * 2 * R * Math.abs(avg)) / mu }
}
