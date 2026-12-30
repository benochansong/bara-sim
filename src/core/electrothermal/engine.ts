import { balance } from '../multiphysics/scheduler'
import { settings, requireModel, type Settings } from './model'
import { grid, type Grid } from './grid'
import { operator } from './matrix'

function electrical(c: Settings, g: Grid, T: Float64Array) {
  const { edges, left, right, dx, dy, t } = g,
    n = T.length
  const rho = T.map((temp) => c.rho20 * 1e-9 * (1 + c.coefficient * (temp - 20)))
  requireModel(
    rho.every((r) => r > 0 && Number.isFinite(r)),
    'TEMPERATURE',
  )
  const G = Float64Array.from(
    edges,
    ({ a, b, area, spacing }) => (2 * area) / (spacing * (rho[a] + rho[b])),
  )
  const terminal = new Float64Array(n),
    rhs = new Float64Array(n)
  for (const a of [...left, ...right]) terminal[a] = (2 * dy * t) / (dx * rho[a])
  for (const a of left) rhs[a] = terminal[a]
  const unit = operator(g, G, terminal)(rhs)
  const admittance = left.reduce((s, a) => s + terminal[a] * (1 - unit[a]), 0)
  requireModel(admittance > 0 && Number.isFinite(admittance), 'PIVOT')
  const volts = c.drive === 'current' ? c.amps / admittance : c.millivolts / 1000
  const phi = unit.map((x) => x * volts)
  const heat = new Float64Array(n),
    Jx = new Float64Array(n),
    Jy = new Float64Array(n),
    net = new Float64Array(n)
  let input = 0,
    output = 0
  for (const a of left) {
    const I = (volts - phi[a]) * terminal[a]
    heat[a] += (I * I) / terminal[a]
    net[a] += I
    input += I
    Jx[a] += I / (2 * dy * t)
  }
  for (const a of right) {
    const I = phi[a] * terminal[a]
    heat[a] += (I * I) / terminal[a]
    net[a] -= I
    output += I
    Jx[a] += I / (2 * dy * t)
  }
  edges.forEach(({ a, b, area, spacing, axis }, i) => {
    const I = G[i] * (phi[a] - phi[b]),
      p = (I * I * spacing) / (2 * area)
    // Each half-cell receives I² times its own resistance.
    heat[a] += p * rho[a]
    heat[b] += p * rho[b]
    net[a] -= I
    net[b] += I
    const J = axis === 'x' ? Jx : Jy
    J[a] += I / (2 * area)
    J[b] += I / (2 * area)
  })
  const maxImbalance = Math.max(...net.map(Math.abs))
  const watts = volts * input,
    joule = heat.reduce((s, p) => s + p, 0)
  const ampsError = Math.abs(input - output)
  requireModel(
    Math.max(maxImbalance, ampsError) <= 1e-6 * Math.max(input, 1e-12) &&
      Math.abs(watts - joule) <= 1e-6 * Math.max(watts, 1e-12),
    'BALANCE',
  )
  return {
    phi,
    Jx,
    Jy,
    heat,
    metrics: { input, output, volts, ohms: 1 / admittance, watts, joule, maxImbalance, ampsError },
  }
}
export function solve(
  input: Settings,
  progress: (step: number, error: number) => void = () => {},
  limit = 80,
) {
  const start = performance.now(),
    parsed = settings.safeParse(input)
  requireModel(parsed.success, 'INPUT')
  const c = parsed.data,
    g = grid(c),
    { dx, dy, t, cells, left, right } = g,
    n = cells.length
  const film = 2 * c.h * dx * dy,
    boundary = c.cooled ? (2 * c.k * dy * t) / dx : 0
  const shunt = new Float64Array(n).fill(film),
    ends = [...left, ...right]
  for (const i of ends) shunt[i] += boundary
  const thermal = operator(
    g,
    Float64Array.from(g.edges, (e) => (c.k * e.area) / e.spacing),
    shunt,
  )
  let T = new Float64Array(n).fill(c.ambient)
  const history: number[] = []
  for (let step = 1; step <= limit; step++) {
    const { heat, phi, Jx, Jy, metrics } = electrical(c, g, T)
    const rise = thermal(heat)
    const next = rise.map((v) => c.ambient + v)
    requireModel(
      next.every((x) => Number.isFinite(x) && x >= -50 && x <= 200),
      'TEMPERATURE',
    )
    const error = Math.max(...next.map((v, i) => Math.abs(v - T[i])))
    history.push(error)
    progress(step, error)
    if (error <= 1e-7) {
      const convection = film * rise.reduce((s, v) => s + v, 0)
      const terminals = boundary * ends.reduce((s, i) => s + rise[i], 0)
      const residual = balance(metrics.watts, convection, terminals, 0)
      requireModel(Math.abs(residual) <= 1e-6 * Math.max(metrics.watts, 1e-12), 'BALANCE')
      const field = cells.map(({ x, y, i, j }, a) => ({
        i,
        j,
        x,
        y,
        T: next[a],
        phi: phi[a],
        Jx: Jx[a],
        Jy: Jy[a],
        J: Math.hypot(Jx[a], Jy[a]),
        q: heat[a] / g.volume,
      }))
      const hottest = field.reduce((p, r, i) => (r.T > field[p].T ? i : p), 0),
        peak = field.reduce((p, r, i) => (r.J > field[p].J ? i : p), 0)
      return {
        field,
        history,
        hottest,
        peak,
        metrics: {
          ...metrics,
          convection,
          terminals,
          residual,
          maxT: field[hottest].T,
          maxJ: field[peak].J,
        },
        ms: performance.now() - start,
      }
    }
    // Relax the electrical resistivity update to limit voltage-driven oscillations.
    for (let i = 0; i < n; i++) T[i] += 0.8 * (next[i] - T[i])
  }
  throw Error('CONVERGENCE')
}
export type Result = ReturnType<typeof solve>
export type Cell = Result['field'][number]
