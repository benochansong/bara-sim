import { check } from '../numerical/scalar'
import { modes } from './transient'
import { sweep } from './harmonic'
import { stage, type Model } from './model'

type Variables = { massFactor: number; stiffnessFactor: number }
type Objectives = { mass: number; peak: number }
export type Candidate = Objectives &
  Variables & {
    index: number
    nominal: number
    acceleration: number
    ok: boolean
    front: boolean
    reason: 'invalid' | 'limit' | 'rate' | ''
  }
export function dominates(a: Objectives, b: Objectives) {
  return a.mass <= b.mass && a.peak <= b.peak && (a.mass < b.mass || a.peak < b.peak)
}
export function candidate(c: Model, p: Variables, tolerance = 0): Model {
  const stages = c.stages.map((s, i) =>
    i === c.sensor
      ? stage.parse({
          mass: s.mass * p.massFactor,
          stiffness: s.stiffness * p.stiffnessFactor * (1 + tolerance),
        })
      : s,
  )
  return { ...c, stages }
}
export function explore(c: Model, progress: (n: number) => void = (count: number) => void count) {
  const { steps, m0, m1, k0, k1, limit, tolerance } = c.design
  check(m1 > m0 && k1 > k0 && c.harmonic.end > c.harmonic.start, 'RANGE')
  const rows: Candidate[] = []
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < steps; j++) {
      const p: Candidate = {
        massFactor: m0 + ((m1 - m0) * i) / (steps - 1),
        stiffnessFactor: k0 + ((k1 - k0) * j) / (steps - 1),
        mass: 0,
        index: rows.length + 1,
        peak: 0,
        acceleration: 0,
        nominal: 0,
        ok: false,
        front: false,
        reason: '',
      }
      try {
        const nominal = candidate(c, p)
        p.mass = nominal.stages.reduce((sum, s) => sum + s.mass, 0)
        for (const t of tolerance ? [0, -tolerance / 100, tolerance / 100] : [0]) {
          const model = t ? candidate(c, p, t) : nominal
          const modal = modes(model)
          if (!t && modal.at(-1)!.hz * 12 > c.rate) p.reason = 'rate'
          const response = sweep(model, modal)
          if (t === 0) p.nominal = response.best.x * 1000
          p.peak = Math.max(p.peak, response.best.x * 1000)
          for (const a of response.rows) p.acceleration = Math.max(a.a, p.acceleration)
        }
        if (p.acceleration > limit) p.reason = 'limit'
        p.ok = !p.reason
      } catch {
        p.reason = 'invalid'
      }
      rows.push(p)
      progress(rows.length)
    }
  for (const p of rows) p.front = p.ok && !rows.some((q) => q.ok && dominates(q, p))
  return rows
}
