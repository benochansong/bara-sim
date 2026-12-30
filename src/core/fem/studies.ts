import { check, finite } from '../numerical/scalar'
import { Complex } from '../numerical/signals'
import { ode } from '../numerical/ode'
import { minimize } from '../numerical/design'
import { nonlinear } from '../numerical/calculus'

import { properties, type Config } from './model'
import { geometry } from './geometry'
import { solve } from './engine'
export { transfer } from './transfer'
export function formulas(c: Config) {
  const { L, A, E, M, I, radius: r, effective, deltaT, alpha } = c,
    F = c.F * c.factor,
    J = (Math.PI * r ** 4) / 2,
    { G } = properties(c)
  check(effective > 0)
  return {
    axialPa: F / A,
    axialStrain: F / (A * E),
    extensionM: (F * L) / (A * E),
    bendingPa: (c.M * c.factor * c.depth) / (2 * I),
    torsionPa: (M * c.factor * r) / J,
    twistRad: (M * c.factor * L) / (G * J),
    cantileverM: (F * L ** 3) / (3 * E * I),
    simpleM: (F * L ** 3) / (48 * E * I),
    expansionM: alpha * deltaT * L,
    bucklingN: (Math.PI ** 2 * E * I) / (effective * L) ** 2,
  }
}
export function oscillator(c: Config) {
  const { mass: m, spring: k, damping: d, frequency: f } = c,
    F = c.F * c.factor
  check(m > 0 && k > 0 && d >= 0 && f >= 0)
  const omega = Math.sqrt(k / m),
    w = 2 * Math.PI * f,
    z = new Complex(k - m * w * w, d * w)
  const response = z.magnitude < 1e-12 * k ? null : new Complex(F).div(z)
  const T = (10 * 2 * Math.PI) / omega,
    dt = Math.min(T / 1000, 0.05 / Math.max(w, omega, d / m))
  const a = (t: number, u: number, v: number) => (F * Math.cos(w * t) - k * u - d * v) / m
  const points = ode((t, [x, v]) => [v, a(t, x, v)], [0, 0], 0, T, dt, 'RK4').points.map(([t, u, v]) => [
    t,
    u,
    v,
    a(t, u, v),
  ])
  return {
    omega,
    hz: omega / (2 * Math.PI),
    amplitude: response?.magnitude ?? null,
    phase: response?.phase ?? null,
    points,
  }
}
export function cubicSpring(k: number, beta: number, F: number) {
  check(k > 0 && beta >= 0)
  return nonlinear(([u]) => [k * u + beta * u ** 3 - F], [F / k])
}
export function study(c: Config, variable: 'n' | 'A' | 'thickness' | 'F' | 'L', opt = false) {
  check(!c.custom, 'GENERATED MESH ONLY')
  const sizes =
    c.example === 20 ? [3, 5, 7, 9] : [1, 2, 3, 4].map((i) => i * ([5, 6].includes(c.example) ? 4 : 1))
  const samples = new Map<
    number,
    {
      x: number
      elements: number
      mass: number
      stress: number
      u: number
      energy: number
      ms: number
      hz?: number
      error?: number
      energyNorm?: number
    }
  >()
  function test(x: number) {
    if (samples.has(x)) return samples.get(x)!
    const p = { ...c, [variable]: x }
    const r = solve(p),
      s = {
        x,
        elements: r.elements.length,
        mass: r.mass,
        stress: r.maxStress,
        u: r.maxDisplacement,
        energy: r.energy,
        ms: r.ms,
        hz: r.modes[0]?.hz,
        error: undefined as number | undefined,
        energyNorm: undefined as number | undefined,
      }
    if (
      variable === 'n' &&
      c.example === 20 &&
      c.support === 'Default' &&
      !c.F &&
      !c.M &&
      !c.gravity &&
      !c.deltaT &&
      !c.extraLocks.length &&
      !c.extraLoads.length
    ) {
      const { L, E, I } = c,
        q = c.q * c.factor,
        h = L / x,
        j = ((x - 1) / 2) * 3,
        u = r.u
      const mid = 0.5 * (u[j + 1] + u[j + 4]) + (h / 8) * (u[j + 2] - u[j + 5])
      s.error = Math.abs(
        mid - (q * (L / 2) ** 2 * (6 * L ** 2 - 4 * L * (L / 2) + (L / 2) ** 2)) / (24 * E * I),
      )
      s.energyNorm = Math.sqrt(Math.abs((q * q * L ** 5) / (20 * E * I) - 2 * r.energy))
    }
    samples.set(x, s)
    return s
  }
  if (opt) {
    check(
      variable === 'A' &&
        c.limit > 0 &&
        ['Truss', 'Space', 'Bar'].includes(geometry(c).kind) &&
        c.yieldPa > 0,
      'USE DUCTILE AXIAL MODEL',
    )
    const best = minimize(
      (x) => test(x).mass,
      c.A * 0.2,
      c.A * 2,
      1e-9,
      12,
      (x) => test(x).stress <= c.yieldPa && test(x).u <= c.limit,
      'Grid',
    )
    return { samples: [...samples.values()].sort((a, b) => a.x - b.x), best: finite(best.solution) }
  }
  for (const x of variable === 'n' ? sizes : [0.5, 0.75, 1, 1.25, 1.5].map((x) => x * c[variable]))
    test(x)
  return { samples: [...samples.values()] }
}
export function analyze(c: Config, task: string, progress: (x: number) => void) {
  progress(5)
  const calculator = formulas(c)
  if (!c.custom && [11, 15, 16].includes(c.example))
    return { calculator, dynamics: c.example === 15 ? oscillator(c) : undefined }
  const solution = solve(c, geometry(c), progress)
  const scan =
    task === 'solve'
      ? undefined
      : study(c, task === 'optimize' ? 'A' : (task as 'n'), task === 'optimize')
  return { solution, calculator, scan }
}
export type Report = {
  solution?: ReturnType<typeof solve>
  calculator: ReturnType<typeof formulas>
  scan?: ReturnType<typeof study>
  dynamics?: ReturnType<typeof oscillator>
}
