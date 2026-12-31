import { check } from '../numerical/scalar'
import type { Model } from './model'

export function rainflow(values: number[]) {
  const turns: number[] = []
  values.forEach((v, i) => {
    check(Number.isFinite(v), 'INVALID')
    const n = turns.length
    if (n && v === values[turns[n - 1]]) return
    if (n > 1 && (v - values[turns[n - 1]]) * (values[turns[n - 1]] - values[turns[n - 2]]) > 0)
      turns.pop()
    turns.push(i)
  })
  const stack: number[] = [],
    bins: { start: number; end: number; mean: number; range: number; count: number }[] = []
  function record(start: number, end: number, count: number) {
    const a = values[start],
      b = values[end]
    bins.push({ start, end, count, mean: (a + b) / 2, range: Math.abs(a - b) })
  }
  for (const index of turns) {
    stack.push(index)
    while (stack.length >= 3) {
      const n = stack.length,
        a = stack[n - 3],
        b = stack[n - 2],
        c = stack[n - 1]
      if (Math.abs(values[c] - values[b]) < Math.abs(values[b] - values[a])) break
      if (n === 3) {
        record(a, b, 0.5)
        stack.shift()
      } else {
        record(a, b, 1)
        stack.splice(n - 3, 2)
      }
    }
  }
  for (let i = 1; i < stack.length; i++) record(stack[i - 1], stack[i], 0.5)
  return bins
}
export function damage(force: number[], c: Model['fatigue']) {
  const stress = force.map((f) => c.preload + (f * c.kt) / c.area)
  const min = Math.min(...stress),
    max = Math.max(...stress)
  check(max < c.ultimate && c.reference < c.ultimate, 'LIMIT')
  let sum = 0,
    count = 0
  const bins = rainflow(stress).map((b) => {
    const amplitude = b.range / 2
    const corrected = amplitude / (c.goodman ? 1 - Math.max(b.mean, 0) / c.ultimate : 1)
    const contribution = (b.count / c.cycles) * (corrected / c.reference) ** c.slope
    sum += contribution
    count += b.count
    return { ...b, amplitude, corrected, contribution }
  })
  check(Number.isFinite(sum * c.blocks), 'LIMIT')
  return { stress, min, max, bins, count, sum, total: sum * c.blocks }
}
