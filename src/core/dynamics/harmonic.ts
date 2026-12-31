import { Complex } from '../numerical/signals'
import { check } from '../numerical/scalar'
import type { Model } from './model'
import type { Response } from './transient'

export function transfer(c: Model, modes: Response['modal'], hz: number) {
  const w = 2 * Math.PI * hz,
    { base, travel, amplitude } = c.harmonic
  // Relative coordinates under uniform ground motion, then restore the base.
  let H = new Complex(base ? 1 : 0)
  for (const m of modes) {
    const participation = base
      ? w * w * m.shape.reduce((s, p, i) => s + p * c.stages[i].mass, 0)
      : m.shape[c.source]
    const den = new Complex(m.w * m.w - w * w, 2 * c.damping * m.w * w)
    check(den.magnitude > 1e-12 * m.w * m.w, 'POLE')
    H = H.plus(new Complex(participation * m.shape[c.sensor]).div(den))
  }
  const x = H.magnitude * (base ? travel * 0.001 : amplitude)
  return { hz, gain: H.magnitude, phase: (H.phase * 180) / Math.PI, x, a: w * w * x }
}
export function sweep(c: Model, modes: Response['modal']) {
  const { start, end, points } = c.harmonic
  check(start < end, 'RANGE')
  const freq = new Set(
    Array.from({ length: points }, (_, i) => start + ((end - start) * i) / (points - 1)),
  )
  for (const m of modes) if (m.hz >= start && m.hz <= end) freq.add(m.hz)
  const rows = [...freq].sort((a, b) => a - b).map((f) => transfer(c, modes, f))
  const best = rows.reduce((a, b) => (a.gain > b.gain ? a : b))
  return { rows, best }
}
