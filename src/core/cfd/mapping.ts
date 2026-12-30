import { check, valid, type V } from '../numerical/scalar'
import { preset } from '../fem/model'
import { convert } from '../multiphysics/units'
export function mapWall(pa: V, L: number, width: number, n = 8, sign = 1) {
  valid(pa)
  check(L > 0 && width > 0 && Number.isInteger(n) && n >= 1 && n <= 500 && Math.abs(sign) === 1)
  const loads = Array(n + 1).fill(0) as V
  let force = 0,
    moment = 0
  pa.forEach((p, i) => {
    const x = (L * (i + 0.5)) / pa.length,
      t = (x * n) / L,
      j = Math.floor(t),
      F = ((convert(p, 'ΔPa', 'ΔPa') * width * L) / pa.length) * sign
    loads[j] += F * (1 - t + j)
    loads[j + 1] += F * (t - j)
    force += F
    moment += x * F
  })
  const forceError = loads.reduce((s, f) => s + f, 0) - force,
    momentError = loads.reduce((s, f, j) => s + (f * j * L) / n, 0) - moment
  check(
    Math.abs(forceError) < 1e-8 * (1 + Math.abs(force)) &&
      Math.abs(momentError) < 1e-8 * (1 + Math.abs(moment)),
    'LOAD MAPPING',
  )
  const fem = {
    ...preset(4),
    n,
    L,
    F: 0,
    extraLoads: loads.map((f, j) => [j, 1, f]),
    source: 'CFD top wall · +Y · Pa → N · width ' + width + ' m',
  }
  return { fem, force, moment, forceError, momentError }
}
