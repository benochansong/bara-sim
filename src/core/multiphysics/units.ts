type Def = [string, number, number?]
export const units: Record<string, Def> = {
  m: ['length', 1],
  mm: ['length', 0.001],
  cm: ['length', 0.01],
  km: ['length', 1000],
  'm²': ['area', 1],
  'm³': ['volume', 1],
  L: ['volume', 0.001],
  kg: ['mass', 1],
  g: ['mass', 0.001],
  tonne: ['mass', 1000],
  s: ['time', 1],
  min: ['time', 60],
  h: ['time', 3600],
  'm/s': ['velocity', 1],
  'km/h': ['velocity', 1 / 3.6],
  'm/s²': ['acceleration', 1],
  N: ['force', 1],
  kN: ['force', 1000],
  Nm: ['torque', 1],
  Pa: ['pressure', 1],
  kPa: ['pressure', 1000],
  MPa: ['pressure', 1e6],
  bar: ['pressure', 1e5],
  'Pa(g)': ['gauge', 1],
  'bar(g)': ['gauge', 1e5],
  ΔPa: ['pressure difference', 1],
  '°C': ['temperature', 1, 273.15],
  K: ['temperature', 1],
  ΔK: ['difference', 1],
  'Δ°C': ['difference', 1],
  V: ['voltage', 1],
  A: ['current', 1],
  Ω: ['resistance', 1],
  W: ['power', 1],
  kW: ['power', 1000],
  MW: ['power', 1e6],
  var: ['reactive', 1],
  J: ['energy', 1],
  kJ: ['energy', 1000],
  MJ: ['energy', 1e6],
  Wh: ['energy', 3600],
  kWh: ['energy', 36e5],
  MWh: ['energy', 36e8],
  RPM: ['angular', Math.PI / 30],
  'rad/s': ['angular', 1],
  'm³/s': ['flow', 1],
  'L/min': ['flow', 1 / 60000],
  'L/s': ['flow', 0.001],
  'kg/s': ['mass flow', 1],
  Hz: ['frequency', 1],
  '%': ['ratio', 0.01],
  ratio: ['ratio', 1],
  bit: ['digital', 1],
  count: ['count', 1],
}
export function convert(x: number, from: string, to: string) {
  const a = units[from],
    b = units[to]
  if (!Object.hasOwn(units, from) || !Object.hasOwn(units, to) || a[0] !== b[0])
    throw Error('UNIT_MISMATCH ' + from + ' → ' + to)
  const si = x * a[1] + (a[2] ?? 0),
    result = (si - (b[2] ?? 0)) / b[1]
  if (!Number.isFinite(result) || (['temperature', 'pressure'].includes(a[0]) && si < 0))
    throw Error('RANGE ' + from)
  return result
}
export function absolute(gaugePa: number, referencePa: number) {
  return convert(gaugePa + referencePa, 'Pa', 'Pa')
}
export type Reading = { source: string; domain: string; time: number; unit: string; value: number }
export class DataBus {
  data = new Map<string, Reading>()
  listeners = new Set<(id: string, v: Reading) => void>()
  subscribe(fn: (id: string, v: Reading) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  publish(id: string, r: Reading) {
    const old = this.data.get(id)
    if (
      old &&
      (old.source !== r.source || old.domain !== r.domain || old.unit !== r.unit || old.time > r.time)
    )
      throw Error('OWNERSHIP_OR_TIME ' + id)
    if (!Number.isFinite(r.time) || r.time < 0) throw Error('TIME ' + id)
    convert(r.value, r.unit, r.unit)
    const value = Object.freeze({ ...r })
    this.data.set(id, value)
    for (const cb of this.listeners) cb(id, value)
  }
  request(id: string, unit: string) {
    const r = this.data.get(id)
    if (!r) throw Error('MISSING_DATA ' + id)
    return convert(r.value, r.unit, unit)
  }
}
