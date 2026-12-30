import { convert, type Reading } from '../multiphysics/units'
import { preset } from './model'
import { check } from '../numerical/scalar'
export function transfer(r: Reading, refC = 20) {
  const source = r.source + ' · ' + r.time + ' s · ' + r.value + ' ' + r.unit
  check(Number.isFinite(r.time) && r.time >= 0)
  if (r.unit === 'ΔPa') return { ...preset(10), F: 0, pressure: convert(r.value, r.unit, 'ΔPa'), source }
  if (r.unit === '°C')
    return {
      ...preset(13),
      deltaT: convert(r.value, r.unit, '°C') - refC,
      source: source + ' · ref ' + refC + ' °C',
    }
  return { ...preset(0), F: convert(r.value, r.unit, 'N'), source }
}
