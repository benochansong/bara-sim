import { check } from '../numerical/scalar'
import type { Model } from './model'
import type { Signal } from './signals'

type Turn = { time: number; value: number; positive: boolean }
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
function regression(x: number[], y: number[]) {
  const mx = mean(x),
    my = mean(y)
  const slope = mean(x.map((v, i) => (v - mx) * (y[i] - my))) / mean(x.map((v) => (v - mx) ** 2))
  const predict = (t: number) => my + slope * (t - mx)
  const variance = mean(y.map((v) => (v - my) ** 2))
  const r2 = variance > 1e-16 ? 1 - mean(x.map((v, i) => (y[i] - predict(v)) ** 2)) / variance : 0
  return { slope, predict, r2 }
}

export function estimate(signal: Signal, settings: Model['decay']) {
  const { samples, rate } = signal,
    { start, end, floor } = settings
  const first = Math.ceil(start * rate),
    last = end === 0 ? samples.length - 1 : Math.floor(end * rate)
  check(last > first && last < samples.length, 'RANGE')
  const turns: Turn[] = []
  for (let i = first + 1; i < last; i++) {
    const a = samples[i - 1],
      b = samples[i],
      c = samples[i + 1]
    if (!((a < b && c <= b) || (a > b && c >= b))) continue
    const delta = (0.5 * (a - c)) / (a - 2 * b + c)
    turns.push({ time: (i + delta) / rate, value: b + 0.25 * (c - a) * delta, positive: a < b })
  }
  // Adjacent maximum–minimum pairs cancel any constant sensor offset.
  const pairs = []
  for (let i = 0; i + 1 < turns.length; i += 2) {
    const a = turns[i],
      b = turns[i + 1]
    check(a.positive !== b.positive, 'NOISY')
    const amplitude = Math.abs(a.value - b.value) / 2
    if (amplitude <= 0) continue
    pairs.push({ time: (a.time + b.time) / 2, amplitude, first: a, second: b })
  }
  check(pairs.length >= 4, 'SHORT')
  const limit = (Math.max(...pairs.map((a) => a.amplitude)) * floor) / 100
  const kept = []
  for (const p of pairs) {
    if (p.amplitude < limit) break
    kept.push(p)
  }
  check(kept.length >= 4, 'SHORT')
  const times = kept.map((p) => p.time)
  const period = regression(
    times.map((_, i) => i),
    times,
  ).slope
  const intervals = times.slice(1).map((v, i) => v - times[i])
  const jitter = Math.sqrt(mean(intervals.map((v) => (v / period - 1) ** 2)))
  const fit = regression(
    times,
    kept.map((p) => Math.log(p.amplitude)),
  )
  const decay = -fit.slope,
    delta = decay * period,
    damped = 1 / period
  const zeta = delta / Math.hypot(2 * Math.PI, delta),
    natural = Math.hypot(damped, decay / (2 * Math.PI))
  const rows = kept.map((p) => {
    const predicted = Math.exp(fit.predict(p.time))
    return { ...p, predicted, residual: p.amplitude - predicted }
  })
  const issue =
    period * rate < 12
      ? 'SPARSE'
      : decay <= 0 || delta < 1e-5
        ? 'GROWING'
        : fit.r2 < 0.98 || jitter > 0.03
          ? 'MIXED'
          : ''
  return { rows, first, last, delta, damped, natural, zeta, r2: fit.r2, jitter, accepted: !issue, issue }
}
export type Estimate = ReturnType<typeof estimate>
export function decayCSV(e: Estimate) {
  return [
    'time_s,extremum1_s,a1_m_s2,extremum2_s,a2_m_s2,amplitude_m_s2,fit_m_s2,residual_m_s2',
    ...e.rows.map((p) =>
      [
        p.time,
        p.first.time,
        p.first.value,
        p.second.time,
        p.second.value,
        p.amplitude,
        p.predicted,
        p.residual,
      ].join(','),
    ),
  ].join('\n')
}
