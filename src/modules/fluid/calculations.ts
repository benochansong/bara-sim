import { type Fluid, type Line, has, valves, pumps } from './catalog'
import type { Part } from './design'
export const g = 9.81
export function area(d: number) {
  if (!Number.isFinite(d) || d <= 0) throw Error('Diameter')
  return (Math.PI * d * d) / 4
}
export const hydro = (rho: number, h: number) => rho * g * h
export const force = (dp: number, A: number) => dp * A
export function friction(re: number, relative: number) {
  if (re <= 0) return 0
  const lam = 64 / re
  if (re <= 2000) return lam
  const turbulent = 0.25 / Math.log10(relative / 3.7 + 5.74 / re ** 0.9) ** 2
  return re >= 4000 ? turbulent : lam + ((turbulent - lam) * (re - 2000)) / 2000
}
export function pipeFlow(
  q: number,
  d: number,
  l: number,
  roughMm: number,
  k: number,
  rho: number,
  mu: number,
) {
  if (!(l > 0 && rho > 0 && mu > 0 && k >= 0 && roughMm >= 0 && Number.isFinite(q))) throw Error('Input')
  const A = area(d),
    v = q / A,
    re = (rho * Math.abs(v) * d) / mu,
    f = friction(re, (roughMm * 0.001) / d),
    dyn = rho * v * v * 0.5
  return { A, v, re, f, major: ((f * l) / d) * dyn, minor: k * dyn }
}
export const gasDensity = (abs: number, temp: number) => abs / (287.05 * (temp + 273.15))
export const compressor = (o: Part) => o.kind.endsWith('Compressor')
export const powered = (o: Part) => has(pumps, o.kind) || compressor(o)
export function pumpRise(o: Part, q: number, rpm: number, f: Fluid) {
  if (!powered(o) || rpm <= 0 || o.line.fault === 'Pump failure' || !o.equipment.enabled) return 0
  const p = o.line,
    n = rpm / p.rated,
    x = (Math.max(0, q) * 1000) / p.ratedFlow
  const positive = [
    'Gear Pump',
    'Piston Pump',
    'Diaphragm Pump',
    'Hydraulic Pump',
    'Positive Displacement Pump',
  ].includes(o.kind)
  const rated = compressor(o) ? p.pressure * 1000 : hydro(f.rho, p.head)
  return rated * ((positive ? 4 : 1.25) * n * n - (positive ? 3 : 0.25) * x * x)
}
export function opening(o: Part, pin: number, pout: number) {
  const p = o.line
  if (!has(valves, o.kind)) return 1
  if (p.fault === 'Valve failure' || p.direction === 'Hold') return 0
  if (o.kind.includes('Relief'))
    return Math.max(0, Math.min(1, (pin / 1000 - p.setpoint) / Math.max(1, p.setpoint * 0.1)))
  if (p.automatic || o.kind === 'Pressure Reducing Valve' || o.kind === 'Pressure Regulator')
    return Math.max(0.001, Math.min(1, (p.setpoint - pout / 1000) / Math.max(1, 0.2 * p.setpoint)))
  return p.opening / 100
}
export function resistance(o: Part, u: number) {
  const k = o.line.k
  if (o.line.fault === 'Filter blockage') return k + 10000
  if (!has(valves, o.kind)) return k
  const base = ([0.08, 0.15, 10, 0.4, 2, 5, 3, 6, 2, 5, 3, 6] as const)[
    valves.indexOf(o.kind as (typeof valves)[number])
  ]
  return k + ((base ?? 2) + 1) / Math.max(0.000001, u) ** (o.kind === 'Globe Valve' ? 2 : 3) - 1
}
export function effective(p: Line, retract: boolean) {
  if (p.rod >= p.bore) throw Error('Rod')
  return area(p.bore) - (retract ? (Math.PI * p.rod ** 2) / 4 : 0)
}
export function tankStep(volume: number, rate: number, dt: number, max: number) {
  const raw = volume + rate * dt
  return {
    volume: Math.max(0, Math.min(max, raw)),
    overflow: Math.max(0, raw - max),
    shortfall: Math.max(0, -raw),
  }
}
