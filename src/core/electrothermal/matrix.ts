import { CSR, type Entry } from '../numerical/sparse'
import { requireModel } from './model'
import type { Grid } from './grid'

// The grid is column-major. With void cells removed the half bandwidth is at most ny.
// Assemble shared internal faces exactly once. The boundary shunts anchor the potential.
export function operator(g: Grid, conductance: Float64Array, shunt: Float64Array) {
  const entries: Entry[] = [],
    diag = shunt.slice(),
    n = diag.length
  g.edges.forEach(({ a, b }, i) => {
    const v = conductance[i]
    diag[a] += v
    diag[b] += v
    entries.push([a, b, -v], [b, a, -v])
  })
  diag.forEach((v, i) => entries.push([i, i, v]))
  const csr = new CSR(n, n, entries)
  // Banded Cholesky for these small, symmetric positive definite grids.
  const width = g.ny,
    stride = width + 1,
    lower = new Float64Array(stride * n)
  for (let i = 0; i < n; i++) {
    const offset = i * stride
    csr.row(i, (j, v) => {
      if (j <= i) lower[offset + i - j] = v
    })
    const first = Math.max(0, i - width)
    for (let j = first; j <= i; j++) {
      const row = j * stride
      let v = lower[offset + i - j]
      for (let k = first; k < j; k++) v -= lower[offset + i - k] * lower[row + j - k]
      if (i === j) {
        requireModel(v > 0 && Number.isFinite(v), 'PIVOT')
        lower[offset] = Math.sqrt(v)
      } else lower[offset + i - j] = v / lower[row]
    }
  }
  return (rhs: Float64Array) => {
    const x = rhs.slice()
    for (let i = 0; i < n; i++) {
      for (let j = Math.max(0, i - width); j < i; j++) x[i] -= lower[i * stride + i - j] * x[j]
      x[i] /= lower[i * stride]
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j <= Math.min(n - 1, i + width); j++) x[i] -= lower[j * stride + j - i] * x[j]
      x[i] /= lower[i * stride]
    }
    return x
  }
}
