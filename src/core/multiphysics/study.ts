import type { Project } from '../project/model'
import { Kernel } from './coupling'
import { random } from './scheduler'
import { component } from './schema'
import { batch } from '../../modules/energy/engine'
export const variables = [
  'currentA',
  'voltageV',
  'rpm',
  'load',
  'efficiency',
  'valve',
  'resistanceOhm',
  'areaM2',
  'deltaK',
  'capacityKWh',
  'count',
  'baseKW',
] as const
export type Study = {
  id: string
  variable: (typeof variables)[number]
  distribution: string
  low: number
  high: number
  count: number
  seed: number
  duration: number
  metric: string
  maxW: number
  maxPa: number
  maxC: number
  custom: string
  timeout: number
}
export function study(p: Project, c: Study) {
  const start = performance.now(),
    results: { x: number; y: number; allowed: boolean }[] = []
  if (
    !Number.isInteger(c.count) ||
    c.count < 2 ||
    c.count > 200 ||
    c.low > c.high ||
    c.duration <= 0 ||
    c.duration > 3600 ||
    c.timeout <= 0 ||
    c.timeout > 10000
  )
    throw Error('Invalid bounds')
  const o = p.objects.find((x) => x.id === c.id)
  if (!o) throw Error('Select equipment')
  let seed = c.seed
  const rand = () => {
    seed = random(seed)
    return (seed + 0.5) / 4294967296
  }
  const custom = c.custom.split(',').map((x) => (x.trim() ? Number(x) : NaN))
  for (let j = 0; j < c.count; j++) {
    if (performance.now() - start > c.timeout) throw Error('Batch time limit')
    const d = c.distribution
    const u =
      d === 'Grid'
        ? j / (c.count - 1)
        : d === 'Normal'
          ? 0.5 + (Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand())) / 6
          : d === 'Triangular'
            ? (rand() + rand()) / 2
            : rand()
    const x = d === 'Custom' ? custom[j] : c.low + Math.min(1, Math.max(0, u)) * (c.high - c.low)
    if (!Number.isFinite(x) || x < c.low || x > c.high) throw Error('Sample out of bounds')
    const q = structuredClone(p),
      v = q.objects.find((a) => a.id === c.id)!
    let m: Record<string, number>
    if (v.coupled && c.variable in v.coupled) {
      v.coupled = component.parse({ ...v.coupled, [c.variable]: x })
      const k = new Kernel(q)
      for (let i = 0; i < Math.ceil(c.duration * 50); i++) {
        if (i % 50 === 0 && performance.now() - start > c.timeout) throw Error('Batch time limit')
        k.step(Math.min(0.02, c.duration - i * 0.02))
      }
      m = k.metrics
    } else if (v.power && ['count', 'capacityKWh', 'baseKW'].includes(c.variable)) {
      if (q.objects.some((a) => a.power && a.power.source !== 'Profile'))
        throw Error('Live loads require real-time integration')
      if ((c.variable === 'count' && !Number.isInteger(x)) || x <= 0)
        throw Error('Positive capacity / whole panels required')
      v.power = { ...v.power, [c.variable]: x }
      m = batch(q, {}, c.duration / 3600).summary
    } else throw Error('Unsupported parameter')
    const y = m[c.metric]
    if (!Number.isFinite(y)) throw Error('Select a compatible metric')
    const allowed =
      (m['Input W'] ?? m['Peak demand kW'] * 1000) <= c.maxW &&
      (m['Peak °C'] ?? 0) <= c.maxC &&
      (m['Pressure Pa'] ?? 0) <= c.maxPa &&
      !(m['Unserved kWh'] > 1e-8)
    results.push({ x, y, allowed })
  }
  const a = results.map((r) => r.y).sort((x, y) => x - y),
    mean = a.reduce((n, x) => n + x, 0) / a.length
  const valid = results.filter((r) => r.allowed).sort((a, b) => a.y - b.y)
  return {
    results,
    stats: {
      mean,
      SD: Math.sqrt(a.reduce((n, x) => n + (x - mean) ** 2, 0) / a.length),
      P05: a[Math.floor(0.05 * a.length)],
      P50: a[Math.floor(0.5 * a.length)],
      P95: a[Math.floor(0.95 * a.length)],
      feasible: valid.length,
      'Min at': valid[0]?.x,
      'Max at': valid.at(-1)?.x,
      'Elapsed ms': performance.now() - start,
    },
  }
}
