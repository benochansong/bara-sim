export type Solver = {
  id: string
  period: number
  priority?: number
  after?: string[]
  init?: () => void
  step: (dt: number, time: number) => void
  close?: () => void
}
export type Stat = { elapsed: number; calls: number; ms: number; dt: number; time: number }
export class Scheduler {
  tasks: Solver[] = []
  stats = new Map<string, Stat>()
  failed = ''
  time = 0
  register(task: Solver) {
    if (
      this.stats.has(task.id) ||
      task.period < 0 ||
      !Number.isFinite(task.period) ||
      task.after?.some((id) => !this.stats.has(id))
    )
      throw Error('DEPENDENCY ' + task.id)
    task.init?.()
    const floor = Math.max(
      0,
      ...(task.after ?? []).map((id) => this.tasks.findIndex((x) => x.id === id) + 1),
    )
    const index = this.tasks.findIndex((x, i) => i >= floor && (x.priority ?? 0) < (task.priority ?? 0))
    this.tasks.splice(index < 0 ? this.tasks.length : index, 0, task)
    this.stats.set(task.id, { elapsed: 0, calls: 0, ms: 0, dt: 0, time: 0 })
  }
  advance(dt: number) {
    if (!(dt > 0 && Number.isFinite(dt))) throw Error('STEP')
    this.time += dt
    for (const task of this.tasks) {
      const s = this.stats.get(task.id)!
      s.elapsed += dt
      const h = task.period || dt
      let n = 0
      while (s.elapsed + 1e-10 >= h) {
        const start = performance.now()
        try {
          if (++n > 256) throw Error('SUBSTEP_LIMIT')
          task.step(h, s.time + h)
        } catch (err) {
          this.failed = task.id
          throw err
        }
        s.ms += performance.now() - start
        s.calls++
        s.dt = h
        s.time += h
        s.elapsed -= h
      }
    }
  }
  close() {
    for (const x of [...this.tasks].reverse()) x.close?.()
    this.tasks = []
    this.stats.clear()
    this.time = 0
    this.failed = ''
  }
}
export function root(fn: (x: number) => number, hi: number, tol: number, max: number) {
  let lo = 0,
    x = 0,
    error = Infinity
  if (fn(0) > 0 || fn(hi) < 0) throw Error('NO_BRACKET')
  for (let i = 1; i <= max; i++) {
    x = (lo + hi) / 2
    const y = fn(x)
    error = Math.abs(y)
    if (error <= tol) return { x, error, iterations: i }
    if (y > 0) hi = x
    else lo = x
  }
  throw Error('NON_CONVERGENCE · residual ' + error)
}
export function random(seed: number) {
  return (Math.imul(1664525, seed) + 1013904223) >>> 0
}
export const balance = (input: number, output: number, loss: number, stored: number) =>
  input - output - loss - stored
