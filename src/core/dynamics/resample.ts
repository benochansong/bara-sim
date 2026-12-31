import { check } from '../numerical/scalar'
import type { Signal } from './signals'
import type { Model } from './model'

type Band = { rate: number; cutoff: number }
export function parameters(s: { rate: number; samples: number[] }, b: Band) {
  const { rate, cutoff } = b,
    ratio = rate / s.rate
  const size = Math.floor((s.samples.length - 1) * ratio + 1e-9) + 1
  const radius = Math.ceil((8 * s.rate) / cutoff)
  const valid =
    rate >= 0.01 &&
    rate <= 1e6 &&
    cutoff > 0 &&
    cutoff <= 0.45 * Math.min(rate, s.rate) &&
    size >= 16 &&
    size <= 16385 &&
    radius <= 512 &&
    2 * radius < s.samples.length
  return { valid, size, radius }
}
const sinc = (x: number) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x))
export function resample(s: Signal, b: Band): Signal {
  const { valid, size, radius } = parameters(s, b)
  check(valid, 'BAND')
  const end = s.samples.length - 1,
    band = (2 * b.cutoff) / s.rate
  const samples = Array.from({ length: size }, (_, i) => {
    // Evaluate the low-pass kernel at each requested time, with even reflection at both ends.
    const pos = (i * s.rate) / b.rate
    let sum = 0,
      weight = 0
    for (let k = Math.ceil(pos - radius); k <= Math.floor(pos + radius); k++) {
      const u = pos - k,
        a = (Math.PI * u) / radius
      const w = band * sinc(band * u) * (0.42 + 0.5 * Math.cos(a) + 0.08 * Math.cos(2 * a))
      const j = k < 0 ? -k : k > end ? 2 * end - k : k
      sum += w * s.samples[j]
      weight += w
    }
    return sum / weight
  })
  return { ...s, rate: b.rate, samples }
}
export function recording(s: Model['signal']) {
  check(s.record, 'RECORD')
  return s.processing ? resample(s.record, s.processing) : s.record
}
