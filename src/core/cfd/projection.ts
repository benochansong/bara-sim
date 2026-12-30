import { CSR, type Entry } from '../numerical/sparse'
import { check, finite } from '../numerical/scalar'
import type { Domain } from './model'
// Negative discrete divergence of the MAC gradient. Use the same face distances for correction.
export function poisson(g: Domain) {
  const { cells, lid, outlet, dx, dy, s, N, mask } = g,
    n = cells.length,
    ref = lid ? cells[0] : -1
  const id = new Int32Array(N),
    entries: Entry[] = [],
    ends = new Set(outlet)
  cells.forEach((k, i) => (id[k] = i))
  const diag = new Float64Array(n)
  cells.forEach((k, i) => {
    if (k === ref) diag[i] = 1
    else {
      for (const a of [-1, 1, -s, s])
        if (mask[k + a]) {
          const w = 1 / (Math.abs(a) === 1 ? dx : dy) ** 2
          diag[i] += w
          if (k + a !== ref) entries.push([i, id[k + a], -w])
        }
      if (ends.has(k)) diag[i] += 2 / dx ** 2
    }
    check(diag[i] > 0, 'SINGULAR PRESSURE MATRIX')
    entries.push([i, i, diag[i]])
  })
  const { ptr, col, data, bytes } = new CSR(n, n, entries)
  const x = new Float64Array(n),
    r = x.slice(),
    q = x.slice(),
    d = x.slice()
  function mv(v: Float64Array, i: number) {
    let z = 0
    for (let j = ptr[i]; j < ptr[i + 1]; j++) z += data[j] * v[col[j]]
    return z
  }
  function project(
    u: Float64Array,
    v: Float64Array,
    p: Float64Array,
    dt: number,
    rho: number,
    tol: number,
    max: number,
  ) {
    let err = 0,
      h = 0,
      it = 0
    for (let i = 0; i < n; i++) {
      const k = cells[i],
        div = (u[k + 1] - u[k]) / dx + (v[k + s] - v[k]) / dy
      r[i] = (k === ref ? 0 : (-div * rho) / dt) - mv(x, i)
      d[i] = r[i] / diag[i]
      h += d[i] * r[i]
      err = Math.max(err, Math.abs(r[i]))
    }
    const target = (tol * rho) / dt / (lid ? Math.sqrt(n) : 2)
    while (err > target) {
      check(++it <= max, 'PRESSURE NOT CONVERGED')
      let den = 0
      for (let i = 0; i < n; i++) {
        q[i] = mv(d, i)
        den += q[i] * d[i]
      }
      check(den > 0, 'SINGULAR PRESSURE MATRIX')
      const alpha = h / den
      let next = 0
      err = 0
      for (let i = 0; i < n; i++) {
        x[i] += alpha * d[i]
        r[i] -= alpha * q[i]
        next += (r[i] * r[i]) / diag[i]
        err = Math.max(err, Math.abs(r[i]))
      }
      for (let i = 0; i < n; i++) d[i] = r[i] / diag[i] + (next / h) * d[i]
      h = next
    }
    for (let i = 0; i < n; i++) p[cells[i]] = finite(x[i])
    for (const k of cells) {
      if (mask[k - 1]) u[k] -= ((dt / rho) * (p[k] - p[k - 1])) / dx
      if (mask[k - s]) v[k] -= ((dt / rho) * (p[k] - p[k - s])) / dy
    }
    for (const k of outlet) u[k + 1] += (((2 * dt) / rho) * p[k]) / dx
    return { iterations: it, pressureResidual: finite(err) }
  }
  return { project, bytes }
}
