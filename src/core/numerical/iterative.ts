import { add, sub, dot, norm, scale, count, check, type V } from './scalar'
import { CSR } from './sparse'
export function iterate(
  A: CSR,
  b: V,
  method: string,
  {
    guess = b.map(() => 0),
    max = 500,
    abs = 1e-9,
    rel = 1e-9,
    omega = 1,
    pre = false,
    positive = false,
  } = {},
) {
  count(max)
  check(
    A.n === A.m &&
      b.length === A.n &&
      guess.length === A.n &&
      abs > 0 &&
      rel >= 0 &&
      omega > 0 &&
      omega < 2,
  )
  check(method !== 'CG' || positive, 'CONFIRM SPD')
  const diag = b.map((_, i) => {
    let d = 0
    A.row(i, (j, v) => {
      if (i === j) d = v
    })
    return d
  })
  const P = (v: V) => (pre ? v.map((t, i) => t / diag[i]) : v)
  if (pre || !['CG', 'BiCGSTAB', 'GMRES'].includes(method)) check(diag.every(Boolean), 'ZERO DIAGONAL')
  let x = guess.slice(),
    r = sub(b, A.mv(x)),
    p = P(r),
    rho = dot(r, p),
    v = b.map(() => 0),
    alpha = 1,
    w = 1,
    old = 1
  const shadow = r,
    history = [norm(r)],
    tol = abs + rel * norm(b),
    times = [0],
    start = performance.now()
  const record = () => {
    r = sub(b, A.mv(x))
    history.push(norm(r))
    times.push(performance.now() - start)
  }
  const running = () =>
    history.length <= max && history.at(-1)! > tol && history.at(-1)! < 1e12 * history[0]
  while (running()) {
    if (method === 'CG') {
      const q = A.mv(p),
        d = dot(p, q)
      check(d > 0, 'SPD BREAKDOWN')
      x = add(x, scale(p, rho / d))
      record()
      const z = P(r),
        next = dot(z, r)
      p = add(z, scale(p, next / rho))
      rho = next
      continue
    }
    if (method === 'BiCGSTAB') {
      const h = dot(shadow, r)
      check(h && w, 'BREAKDOWN')
      p = history.length === 1 ? r : add(r, scale(sub(p, scale(v, w)), ((h / old) * alpha) / w))
      v = A.mv(P(p))
      alpha = h / dot(shadow, v)
      const s = sub(r, scale(v, alpha))
      x = add(x, scale(P(p), alpha))
      if (norm(s) > tol) {
        const t = A.mv(P(s))
        w = dot(t, s) / dot(t, t)
        x = add(x, scale(P(s), w))
      }
      old = h
    } else if (method === 'GMRES') {
      // Restarted GMRES via orthonormal Krylov basis and incremental QR of A P V.
      const U: V[] = [],
        Q: V[] = [],
        K = [scale(r, 1 / norm(r))]
      for (let j = 0; j < Math.min(24, b.length) && running(); j++) {
        let u = P(K[j]),
          q = A.mv(u),
          k = q
        for (const z of K) k = sub(k, scale(z, dot(z, k)))
        if (norm(k) > 0) K.push(scale(k, 1 / norm(k)))
        Q.forEach((z, i) => {
          const h = dot(z, q)
          q = sub(q, scale(z, h))
          u = sub(u, scale(U[i], h))
        })
        const d = norm(q)
        check(d > 0, 'STAGNATED')
        U.push(scale(u, 1 / d))
        Q.push(scale(q, 1 / d))
        x = add(x, scale(U[j], dot(Q[j], r)))
        record()
        check(!running() || K.length > j + 1, 'STAGNATED')
      }
      continue
    } else {
      check(['Jacobi', 'Gauss-Seidel', 'SOR'].includes(method))
      const last = method === 'Jacobi' ? x.slice() : x
      for (let i = 0; i < b.length; i++) {
        let e = b[i]
        A.row(i, (j, t) => (e -= last[j] * t))
        x[i] += ((method === 'SOR' ? omega : 1) * e) / diag[i]
      }
    }
    record()
  }
  const residual = history.at(-1)!
  return {
    solution: x,
    residual,
    iterations: history.length - 1,
    history,
    times,
    status:
      residual <= tol
        ? 'CONVERGED'
        : residual >= 1e12 * history[0]
          ? 'DIVERGED'
          : residual === history.at(-2)
            ? 'STAGNATED'
            : 'MAX ITERATIONS REACHED',
  }
}
