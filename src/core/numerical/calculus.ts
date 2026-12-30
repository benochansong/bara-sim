import { finite, check, count, norm, add, scale, valid, type V, type M } from './scalar'
import { direct } from './matrix'
type F = (x: number) => number
export function derivative(f: F, x: number, h = 1e-5, mode = 'Central') {
  check(h > 0 && x + h !== x && x - h !== x, 'STEP TOO SMALL')
  return finite(
    mode === 'Forward'
      ? (f(x + h) - f(x)) / h
      : mode === 'Backward'
        ? (f(x) - f(x - h)) / h
        : mode === 'Second'
          ? (f(x + h) - 2 * f(x) + f(x - h)) / (h * h)
          : (f(x + h) - f(x - h)) / (2 * h),
  )
}
export const gradient = (f: (x: V) => number, x: V, h = 1e-5) =>
  x.map((t, i) => derivative((y) => f(x.map((u, j) => (j === i ? y : u))), t, h))
export function jacobian(f: (x: V) => V, x: V, h = 1e-5) {
  const cols = x.map((t, i) => {
    check(h > 0 && t + h !== t && t - h !== t)
    const g = (y: number) => valid(f(x.map((u, j) => (j === i ? y : u)))),
      b = g(t - h)
    return g(t + h).map((z, j) => finite((z - b[j]) / (2 * h)))
  })
  return cols[0].map((_, i) => cols.map((c) => c[i]))
}
export const hessian = (f: (x: V) => number, x: V, h = 1e-4) => jacobian((y) => gradient(f, y, h), x, h)
export function nonlinear(f: (x: V) => V, x: V, tol = 1e-9, max = 50, J?: (x: V) => M) {
  count(max)
  check(tol > 0)
  const history: V = []
  for (let i = 0; i <= max; i++) {
    const y = f(x),
      e = norm(y)
    history.push(e)
    if (e <= tol)
      return { solution: x, history, residual: e, iterations: i, jacobian: J ? 'analytic' : 'central' }
    if (i === max) break
    const dx = direct(J ? J(x) : jacobian(f, x), scale(y, -1)).solution
    let a = 1
    while (norm(f(add(x, scale(dx, a)))) >= e) {
      a /= 2
      check(a > 1e-8, 'STAGNATED')
    }
    x = add(x, scale(dx, a))
  }
  throw Error('MAX ITERATIONS REACHED')
}
export function root(f: F, a: number, b: number, method = 'Bisection', tol = 1e-9, max = 100) {
  count(max)
  check(tol > 0 && Number.isFinite(tol))
  const history: V = [],
    points: M = []
  let x = b,
    fa = finite(f(a)),
    fb = finite(f(b)),
    c = a,
    fc = fa,
    d = c,
    half = true
  const bracket = method === 'Bisection' || method === 'Brent'
  if (bracket) {
    check((a < b && Math.sign(fa) !== Math.sign(fb)) || fa === 0 || fb === 0, 'NO_BRACKET')
    if (Math.abs(fa) < Math.abs(fb)) {
      ;[a, b] = [b, a]
      ;[fa, fb] = [fb, fa]
    }
  }
  for (let i = 0; i <= max; i++) {
    history.push(Math.abs(fb))
    points.push([b, fb])
    if (Math.abs(fb) <= tol)
      return { solution: b, history, points, residual: Math.abs(fb), iterations: i }
    if (i === max) break
    const mid = (a + b) / 2
    if (method === 'Bisection') x = mid
    else if (method === 'Newton') {
      const g = derivative(f, b)
      check(Math.abs(g) > 1e-14, 'ZERO DERIVATIVE')
      x = b - fb / g
    } else if (method === 'Fixed point') x = b + fb
    else {
      x = b - (fb * (b - a)) / (fb - fa)
      if (method === 'Brent') {
        if (fa !== fc && fb !== fc)
          x =
            (a * fb * fc) / ((fa - fb) * (fa - fc)) +
            (b * fa * fc) / ((fb - fa) * (fb - fc)) +
            (c * fa * fb) / ((fc - fa) * (fc - fb))
        const width = Math.abs(half ? b - c : c - d)
        half =
          !Number.isFinite(x) ||
          (x - (3 * a + b) / 4) * (x - b) >= 0 ||
          Math.abs(x - b) >= width / 2 ||
          width < Number.EPSILON
        if (half) x = mid
      }
    }
    const fx = finite(f(finite(x)))
    d = c
    c = b
    fc = fb
    if (!bracket || Math.sign(fx) === Math.sign(fb)) {
      if (!bracket) {
        a = b
        fa = fb
      }
      b = x
      fb = fx
    } else {
      a = x
      fa = fx
    }
    if (bracket && Math.abs(fa) < Math.abs(fb)) {
      ;[a, b] = [b, a]
      ;[fa, fb] = [fb, fa]
    }
  }
  throw Error('MAX ITERATIONS REACHED')
}
export function integrate(f: F, a: number, b: number, n = 100, method = 'Simpson', tol = 1e-8) {
  count(n, 1e6)
  check(tol > 0)
  if (method === 'Simpson') check(n % 2 === 0, 'EVEN INTERVALS REQUIRED')
  let calls = 0,
    error = 0
  const g = (x: number) => {
    check(++calls <= 4000000, 'EVALUATION LIMIT')
    return finite(f(x))
  }
  const sim = (x: number, y: number) => ((y - x) * (g(x) + 4 * g((x + y) / 2) + g(y))) / 6
  function split(x: number, y: number, s: number, e: number, d: number): number {
    const m = (x + y) / 2,
      l = sim(x, m),
      r = sim(m, y),
      delta = (l + r - s) / 15
    if (Math.abs(delta) <= e) {
      error += Math.abs(delta)
      return l + r + delta
    }
    check(d < 22, 'MAX ITERATIONS REACHED')
    return split(x, m, l, e / 2, d + 1) + split(m, y, r, e / 2, d + 1)
  }
  if (method === 'Adaptive')
    return { solution: finite(split(a, b, sim(a, b), tol, 0)), errorEstimate: error, calls }
  const h = (b - a) / n
  let sum = 0
  for (let i = 0; i < n; i++) {
    const x = a + h * i,
      m = x + h / 2,
      q = h / (2 * Math.sqrt(3))
    sum +=
      method === 'Rectangle'
        ? g(x)
        : method === 'Midpoint'
          ? g(m)
          : method === 'Gaussian'
            ? (g(m - q) + g(m + q)) / 2
            : method === 'Trapezoid'
              ? (g(x) + g(x + h)) / 2
              : i % 2
                ? 0
                : (g(x) + 4 * g(x + h) + g(x + 2 * h)) / 3
  }
  return { solution: finite(sum * h), calls }
}
