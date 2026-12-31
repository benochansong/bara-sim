import { check } from '../numerical/scalar'
import { dynamics, type Model } from './model'
import { recording } from './resample'
import type { Signal } from './signals'
import { transient, type Response } from './transient'

export function reference(c: Model): Signal {
  const { baseline, useCsv } = c.validation
  if (useCsv) {
    check(c.signal.record, 'RECORD')
    return recording(c.signal)
  }
  check(baseline, 'REFERENCE')
  const result = transient(dynamics.parse(baseline))
  return { start: 0, rate: baseline.rate, samples: result.a }
}

// Time in this comparison is relative to the first sample of each series.
function interpolate(s: Signal, t: number) {
  const p = t * s.rate,
    n = s.samples.length
  if (p < -1e-9 || p > n - 1 + 1e-9) return undefined
  const k = Math.max(0, Math.min(n - 1, p)),
    j = Math.floor(k)
  return s.samples[j] + (k - j) * (s.samples[Math.min(n - 1, j + 1)] - s.samples[j])
}
export function compare(r: Response, s: Signal, lag: number) {
  const time: number[] = [],
    model: number[] = [],
    record: number[] = [],
    residual: number[] = []
  for (const [i, t] of r.time.entries()) {
    const a = interpolate(s, t + lag / 1000)
    if (a === undefined) continue
    time.push(t)
    model.push(r.a[i])
    record.push(a)
    residual.push(r.a[i] - a)
  }
  const n = time.length
  check(n >= 16, 'OVERLAP')
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / n
  const rms = (v: number[]) => Math.sqrt(mean(v.map((x) => x * x)))
  const mc = mean(model),
    rc = mean(record),
    rmse = rms(residual),
    den = rms(record)
  let xx = 0,
    yy = 0,
    xy = 0
  for (let i = 0; i < n; i++) {
    const x = model[i] - mc,
      y = record[i] - rc
    xx += x * x
    yy += y * y
    xy += x * y
  }
  const correlation =
    xx * yy > 0 &&
    Math.min(...record) !== Math.max(...record) &&
    Math.min(...model) !== Math.max(...model)
      ? Math.min(1, Math.max(-1, xy / Math.sqrt(xx * yy)))
      : null
  return {
    time,
    model,
    record,
    residual,
    lag,
    n,
    bias: mean(residual),
    rmse,
    max: Math.max(...residual.map(Math.abs)),
    normalized: den ? rmse / den : null,
    correlation,
  }
}
export type Comparison = ReturnType<typeof compare>

// Estimate a relative delay on a fixed overlap. Avoid rewarding a shorter record.
export function align(r: Response, s: Signal, center: number) {
  const dt = r.time[1] - r.time[0],
    end = (s.samples.length - 1) / s.rate
  const radius = Math.min(128, Math.floor((Math.min(end, r.time.at(-1)!) * 0.2) / dt))
  const common = r.time.flatMap((t, i) =>
    t + center / 1000 >= radius * dt && t + center / 1000 <= end - radius * dt ? [i] : [],
  )
  check(radius > 0 && common.length >= 16, 'OVERLAP')
  check(
    common.some((i) => r.a[i] !== r.a[common[0]]) && s.samples.some((x) => x !== s.samples[0]),
    'FLAT',
  )
  let best = Infinity,
    worst = -Infinity,
    lag = 0
  for (let k = -radius; k <= radius; k++) {
    let sum = 0
    for (const i of common) {
      const ref = interpolate(s, r.time[i] + center / 1000 + k * dt)
      check(ref !== undefined, 'OVERLAP')
      sum += (r.a[i] - ref) ** 2
    }
    if (sum < best || (sum === best && Math.abs(k) < Math.abs(lag))) {
      best = sum
      lag = k
    }
    worst = Math.max(worst, sum)
  }
  check(worst > best && Math.abs(center + lag * dt * 1000) <= 1e6, 'FLAT')
  return center + lag * dt * 1000
}
export function comparisonCSV(d: Comparison) {
  return [
    'model_s,reference_relative_s,model_m_s2,reference_m_s2,residual_m_s2',
    ...d.time.map((t, i) => [t, t + d.lag / 1000, d.model[i], d.record[i], d.residual[i]].join(',')),
  ].join('\n')
}
