import solver, { type SolveResult } from 'javascript-lp-solver'
import { random } from '../multiphysics/scheduler'
import { check, count, finite, type V, type M } from './scalar'
import { stats } from './data'
export function minimize(
  f: (x: number) => number,
  a: number,
  b: number,
  tol = 1e-8,
  max = 200,
  allowed = (x: number) => Number.isFinite(x),
  mode = 'Golden',
  seed = 1,
) {
  count(max)
  check(a < b && tol > 0)
  const points: M = [],
    q = (Math.sqrt(5) - 1) / 2
  let best = Infinity,
    solution = a
  function test(x: number) {
    if (!allowed(x)) return Infinity
    const y = finite(f(x))
    points.push([x, y])
    if (y < best) {
      solution = x
      best = y
    }
    return y
  }
  test(a)
  test(b)
  for (let i = 0; i < max; i++) {
    if (mode !== 'Golden') {
      seed = random(seed)
      test(a + (b - a) * (mode === 'Random' ? seed / 2 ** 32 : (i + 1) / (max + 1)))
      continue
    }
    if (b - a <= tol) break
    const u = b - q * (b - a),
      v = a + q * (b - a)
    if (test(u) < test(v)) b = v
    else a = u
  }
  check(Number.isFinite(best), 'NO FEASIBLE SAMPLE')
  return {
    solution,
    best,
    points,
    status: mode !== 'Golden' ? 'SAMPLED' : b - a <= tol ? 'CONVERGED' : 'MAX ITERATIONS REACHED',
    residual: mode === 'Golden' ? b - a : null,
  }
}
export function linearProgram(c: V, A: M, b: V) {
  check(A.length === b.length && c.length > 0 && A.every((r) => r.length === c.length))
  const variables = Object.fromEntries(
    c.map((v, j) => [
      'x' + j,
      { cost: finite(v), ...Object.fromEntries(A.map((r, i) => ['r' + i, finite(r[j])])) },
    ]),
  )
  const constraints = Object.fromEntries(b.map((v, i) => ['r' + i, { max: finite(v) }]))
  const r = solver.Solve({ optimize: 'cost', opType: 'min', constraints, variables }) as SolveResult
  if (!r.feasible) throw Error('INFEASIBLE')
  if (!r.bounded) throw Error('UNBOUNDED')
  return r
}
export function sample(
  f: (x: number) => number,
  n: number,
  a: number,
  b: number,
  seed: number,
  dist: string,
  custom: V = [],
) {
  count(n)
  check(a < b && Number.isInteger(seed))
  const rand = () => {
    seed = random(seed)
    return (seed + 0.5) / 2 ** 32
  }
  const points = Array.from({ length: n }, () => {
    let x = 0
    for (let i = 0; i < 100; i++) {
      const z = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand())
      x =
        dist === 'Custom'
          ? custom[Math.floor(rand() * custom.length)]
          : a +
            (b - a) *
              (dist === 'Normal'
                ? 0.5 + z() / 6
                : dist === 'Lognormal'
                  ? Math.exp(z() * 0.4) / 3
                  : dist === 'Triangular'
                    ? (rand() + rand()) / 2
                    : rand())
      if (x >= a && x <= b) break
    }
    check(x >= a && x <= b, 'INVALID DISTRIBUTION')
    return [x, finite(f(x))]
  })
  return { points, ...stats(points.map((p) => p[1])) }
}
