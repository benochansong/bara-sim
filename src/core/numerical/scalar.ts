export function check(x: unknown, msg = 'INVALID INPUT'): asserts x {
  if (!x) throw Error(msg)
}
export function finite(x: number) {
  check(Number.isFinite(x), 'NUMERICAL FAILURE')
  return x
}
export function count(n: number, max = 100000) {
  check(Number.isInteger(n) && n > 0 && n <= max, 'SIZE / MEMORY LIMIT')
  return n
}
export type V = number[]
export type M = V[]
export function valid(a: V) {
  count(a.length, 2000000)
  check(a.every(Number.isFinite))
  return a
}
export function zip(a: V, b: V, f: (x: number, y: number) => number) {
  check(a.length === b.length)
  return valid(a.map((x, i) => f(x, b[i])))
}
export const add = (a: V, b: V) => zip(a, b, (x, y) => x + y),
  sub = (a: V, b: V) => zip(a, b, (x, y) => x - y),
  scale = (a: V, s: number) => valid(a.map((x) => x * s)),
  dot = (a: V, b: V) => finite(zip(a, b, (x, y) => x * y).reduce((s, v) => s + v, 0)),
  norm = (a: V) => finite(valid(a).reduce((s, v) => Math.hypot(s, v), 0)),
  unit = (a: V) => scale(a, 1 / norm(a)),
  distance = (a: V, b: V) => norm(sub(a, b)),
  projection = (a: V, b: V) => scale(unit(b), dot(a, unit(b))),
  angle = (a: V, b: V) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))))
export function cross(a: V, b: V) {
  check(a.length === 3 && b.length === 3, '3D ONLY')
  return valid(a.map((_, i) => a[(i + 1) % 3] * b[(i + 2) % 3] - a[(i + 2) % 3] * b[(i + 1) % 3]))
}
export const polynomial = (a: V, x: number) => finite(valid(a).reduceRight((p, v) => p * x + v, 0))
export const errors = (v: number, r: number) => ({
  absolute: finite(Math.abs(v - r)),
  relative: r ? Math.abs((v - r) / r) : null,
  percent: r ? 100 * Math.abs((v - r) / r) : null,
})
// Augmented matrix is consumed in place. Preserve circuit pivot tolerance.
export function solveMatrix(a: number[][], jordan = false, tolerance = 1e-15) {
  const n = a.length
  for (let i = 0; i < n; i++) {
    let b = i
    for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[b][i])) b = j
    if (Math.abs(a[b][i]) <= tolerance) throw Error('Floating node or conflicting sources')
    ;[a[i], a[b]] = [a[b], a[i]]
    for (let j = jordan ? 0 : i + 1; j < n; j++) {
      if (i === j) continue
      if (!a[j][i]) continue
      const f = a[j][i] / a[i][i]
      for (let k = i; k <= n; k++) a[j][k] -= f * a[i][k]
    }
  }
  const result = Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let b = a[i][n]
    for (let j = i + 1; j < n; j++) b -= a[i][j] * result[j]
    result[i] = b / a[i][i]
    if (!isFinite(result[i])) throw Error('Solver failure')
  }
  return result
}
