import { check, count, valid, sub, add, scale, norm, type V, type M } from './scalar'
import { nonlinear } from './calculus'
import type { Solver } from '../multiphysics/scheduler'
type RHS = (t: number, y: V) => V
export function ode(
  f: RHS,
  y: V,
  t: number,
  end: number,
  dt: number,
  method = 'RK4',
  tol = 1e-7,
  min = 1e-10,
  max = dt * 10,
) {
  check(dt > 0 && end > t && tol > 0 && max >= min && min > 0 && Number.isFinite(end - t))
  const points: M = [[t, ...valid(y)]]
  let rejected = 0,
    error = 0
  const shift = (a: V, b: V, h: number) => add(a, scale(b, h))
  function rk(t: number, x: V, h: number) {
    const a = f(t, x),
      b = f(t + h / 2, shift(x, a, h / 2)),
      c = f(t + h / 2, shift(x, b, h / 2)),
      d = f(t + h, shift(x, c, h))
    return shift(x, add(add(a, d), scale(add(b, c), 2)), h / 6)
  }
  while (t < end) {
    count(points.length + rejected, Math.min(100000, Math.floor(1e6 / (y.length + 1))))
    const h = Math.min(dt, max, end - t)
    check(t + h > t, 'STAGNATED')
    if (method === 'Adaptive') {
      const coarse = rk(t, y, h),
        fine = rk(t + h / 2, rk(t, y, h / 2), h / 2),
        e = norm(sub(fine, coarse)) / 15
      dt = Math.min(max, Math.max(min, h * Math.max(0.2, Math.min(3, 0.9 * (tol / e) ** 0.2))))
      if (e > tol) {
        check(h > min, 'MIN STEP')
        rejected++
        continue
      }
      error = Math.max(error, e)
      y = fine
    } else if (method === 'Implicit')
      y = nonlinear((z) => sub(z, shift(y, f(t + h, z), h)), y, tol).solution
    else if (method === 'RK4') y = rk(t, y, h)
    else if (method === 'Semi-implicit') {
      y = y.slice()
      for (let j = y.length - 1; j >= 0; j--) y[j] += h * f(t, y)[j]
    } else {
      const a = f(t, y)
      y =
        method === 'Euler'
          ? shift(y, a, h)
          : method === 'Heun'
            ? shift(y, add(a, f(t + h, shift(y, a, h))), h / 2)
            : shift(y, f(t + h / 2, shift(y, a, h / 2)), h)
    }
    t = t + h
    if (end - t <= Number.EPSILON * Math.max(Math.abs(end), Math.abs(t)) * Math.max(4, points.length))
      t = end
    points.push([t, ...valid(y)])
  }
  return {
    solution: y,
    points,
    iterations: points.length - 1,
    rejected,
    errorEstimate: method === 'Adaptive' ? error : null,
  }
}
export function scheduledODE(id: string, f: RHS, initial: V, publish: (v: V) => void): Solver {
  let y = initial,
    t = 0
  return {
    id,
    period: 0,
    step(dt) {
      y = ode(f, y, t, t + dt, dt, 'Adaptive').solution
      t += dt
      publish(y)
    },
  }
}
export function daeStep(y: V, z: V, h: number, f: (y: V, z: V) => V, g: (y: V, z: V) => V) {
  check(h > 0 && norm(g(y, z)) < 1e-8, 'INCONSISTENT INITIAL STATE')
  return nonlinear(
    (x) => {
      const u = x.slice(0, y.length),
        v = x.slice(y.length)
      return [...sub(sub(u, y), scale(f(u, v), h)), ...g(u, v)]
    },
    [...y, ...z],
  )
}
