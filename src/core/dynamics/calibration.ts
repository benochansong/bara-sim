import { check } from '../numerical/scalar'
import { type Model, stage } from './model'
import { transient } from './transient'
import { compare, reference } from './validation'

export function updated(c: Model, ratio: number, zeta: number): Model {
  const stages = c.stages.map((v, i) =>
    i !== c.sensor ? v : stage.parse({ ...v, stiffness: v.stiffness * ratio }),
  )
  return { ...c, stages, damping: zeta }
}
type Trial = { ratio: number; zeta: number; rmse: number }
export function calibrate(c: Model, progress: (completed: number, total: number) => void = () => {}) {
  const { lo, hi, z0, z1, percent } = c.calibration
  check(hi > lo && z1 > z0, 'BOUNDS')
  const initial = transient(c)
  const { record, time, model: baseline, n } = compare(initial, reference(c), c.validation.lag)
  const offset = Math.round(time[0] * c.rate),
    split = Math.floor((n * percent) / 100)
  check(split >= 32 && n - split >= 32, 'OVERLAP')
  const training = record.slice(0, split)
  check(Math.max(...training) - Math.min(...training) > 1e-10, 'FLAT')
  function score(values: number[], a: number, b: number, shift = 0) {
    let sum = 0
    for (let i = a; i < b; i++) sum += (values[shift + i] - record[i]) ** 2
    return Math.sqrt(sum / (b - a))
  }
  const trials: Trial[] = [],
    seen = new Set<string>()
  let best: Trial | undefined
  let a = lo,
    b = hi,
    u = z0,
    v = z1,
    attempts = 0
  // A bounded grid refined around the best training pair. Validation does not enter this loop.
  for (let round = 0; round < 4; round++) {
    const dk = (b - a) / 8,
      dz = (v - u) / 8
    for (let i = 0; i <= 8; i++)
      for (let j = 0; j <= 8; j++) {
        const ratio = a + i * dk,
          zeta = u + j * dz
        if (++attempts % 9 === 0) progress(attempts, 324)
        const id = ratio.toPrecision(13) + '/' + zeta.toPrecision(13)
        if (seen.has(id)) continue
        seen.add(id)
        let response
        try {
          response = transient(updated(c, ratio, zeta), false)
        } catch {
          continue
        }
        const rmse = score(response.a, 0, split, offset)
        const trial = { ratio, zeta, rmse }
        trials.push(trial)
        if (!best || rmse < best.rmse) best = trial
      }
    check(best, 'NO_CANDIDATE')
    a = Math.max(lo, best.ratio - dk)
    b = Math.min(hi, best.ratio + dk)
    u = Math.max(z0, best.zeta - dz)
    v = Math.min(z1, best.zeta + dz)
  }
  check(best, 'NO_CANDIDATE')
  const fit = transient(updated(c, best.ratio, best.zeta)).a.slice(offset, offset + n)
  const scores = (a: number[]) => ({ train: score(a, 0, split), test: score(a, split, n) })
  const before = scores(baseline),
    after = scores(fit)
  const improved = after.train + 1e-10 < before.train && after.test + 1e-10 < before.test
  const boundary = Math.min(best.ratio - lo, hi - best.ratio, best.zeta - z0, z1 - best.zeta) < 1e-9
  return {
    best,
    baseline,
    fit,
    record,
    time,
    split,
    trials,
    before,
    after,
    improved,
    boundary,
    skipped: seen.size - trials.length,
  }
}
export type CalibrationResult = ReturnType<typeof calibrate>
