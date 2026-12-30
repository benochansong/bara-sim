import { check, finite, valid, sub, dot, norm, polynomial, type V, type M } from './scalar'
import { dense, Matrix } from './matrix'
import { QR } from 'ml-matrix'
export function stats(a: V) {
  const x = valid(a)
      .slice()
      .sort((a, b) => a - b),
    n = x.length,
    mean = finite(x.reduce((s, v) => s + v / n, 0))
  const q = (p: number) => {
    const i = p * (n - 1),
      k = Math.floor(i)
    return x[k] + (x[Math.ceil(i)] - x[k]) * (i - k)
  }
  const variance = finite(x.reduce((s, v) => s + (v - mean) ** 2 / n, 0))
  return {
    mean,
    median: q(0.5),
    variance,
    sampleVariance: n > 1 ? (variance * n) / (n - 1) : null,
    sd: Math.sqrt(variance),
    min: x[0],
    max: x[n - 1],
    p05: q(0.05),
    p25: q(0.25),
    p75: q(0.75),
    p95: q(0.95),
  }
}
export function compare(a: V, b: V) {
  const x = stats(a),
    y = stats(b),
    d = sub(a, b),
    covariance =
      dot(
        a.map((v) => v - x.mean),
        b.map((v) => v - y.mean),
      ) / a.length
  return {
    covariance,
    correlation: x.sd * y.sd ? covariance / x.sd / y.sd : null,
    RMSE: norm(d) / Math.sqrt(d.length),
    MAE: stats(d.map(Math.abs)).mean,
  }
}
export function interpolate(data: M, method = 'Linear') {
  const rows = data.slice().sort((a, b) => a[0] - b[0]),
    n = rows.length,
    x = valid(rows.map((r) => r[0])),
    y = valid(rows.map((r) => r[1]))
  check(n > 1 && n <= 5000)
  const h = x.slice(1).map((v, i) => v - x[i])
  check(
    h.every((v) => v > 0),
    'DUPLICATE X',
  )
  const d = h.map((v, i) => (y[i + 1] - y[i]) / v),
    m = x.map(() => 0),
    b = m.slice()
  if (method === 'Spline') {
    for (let i = 1; i < n - 1; i++) {
      const g = 2 * (h[i - 1] + h[i]) - h[i - 1] * b[i - 1]
      b[i] = h[i] / g
      m[i] = (6 * (d[i] - d[i - 1]) - h[i - 1] * m[i - 1]) / g
    }
    for (let i = n - 2; i > 0; i--) m[i] -= b[i] * m[i + 1]
  }
  const slope = (i: number) =>
    !i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i])
  return (v: number) => {
    check(v >= x[0] && v <= x[n - 1], 'EXTRAPOLATION')
    const i = x.findIndex((t) => t >= v)
    if (x[i] === v) return y[i]
    const j = i - 1,
      t = (v - x[j]) / h[j],
      u = 1 - t,
      base = u * y[j] + t * y[i]
    if (method === 'Spline')
      return finite(base + (((u ** 3 - u) * m[j] + (t ** 3 - t) * m[i]) * h[j] ** 2) / 6)
    if (method === 'Monotone')
      return finite(base + t * u * h[j] * (u * (slope(j) - d[j]) - t * (slope(i) - d[j])))
    if (method === 'Lagrange') {
      check(n <= 64)
      return finite(
        y.reduce(
          (s, z, k) => s + z * x.reduce((p, r, l) => (k === l ? p : (p * (v - r)) / (x[k] - r)), 1),
          0,
        ),
      )
    }
    return finite(base)
  }
}
export function multilinear(corners: V, t: V): number {
  check(corners.length === 2 ** t.length && t.length <= 3 && t.every((x) => x >= 0 && x <= 1))
  if (!t.length) return finite(corners[0])
  return multilinear(
    corners.filter((_, i) => i % 2 === 0).map((x, i) => x * (1 - t[0]) + t[0] * corners[2 * i + 1]),
    t.slice(1),
  )
}
export function fit(rows: M, method: string, degree = 1) {
  const logX = ['Log', 'Power'].includes(method),
    logY = ['Exponential', 'Power'].includes(method)
  const cols = method === 'Polynomial' ? degree + 1 : 2
  check(cols >= 2 && cols <= 13 && rows.length >= cols)
  const X = (v: number) => finite(logX ? Math.log(v) : v)
  const A = dense(rows.map(([x]) => Array.from({ length: cols }, (_, i) => X(x) ** i)))
  const qr = new QR(A)
  check(qr.isFullRank(), 'RANK DEFICIENT')
  const weights = qr
    .solve(Matrix.columnVector(valid(rows.map(([, y]) => (logY ? Math.log(y) : y)))))
    .to1DArray()
  const predict = (x: number) => {
    const y = polynomial(weights, X(x))
    return finite(logY ? Math.exp(y) : y)
  }
  const y = rows.map((r) => r[1]),
    p = rows.map((r) => predict(r[0])),
    v = stats(y).variance,
    residuals = sub(y, p)
  return {
    predict,
    weights,
    residuals,
    ...compare(y, p),
    R2: v ? 1 - dot(residuals, residuals) / y.length / v : null,
  }
}
