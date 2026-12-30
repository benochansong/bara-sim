import { presets, result, type Book, type Result } from './catalog'
import {
  add,
  sub,
  dot,
  scale,
  cross,
  norm,
  angle,
  projection,
  unit,
  distance,
  check,
  finite,
  count,
  valid,
  type V,
  type M,
} from './scalar'
import { dense, direct, factor, determinant, inverse, Matrix, spd } from './matrix'
import { SVD } from 'ml-matrix'
import { CSR } from './sparse'
import { iterate } from './iterative'
import { derivative, gradient, integrate, nonlinear, root } from './calculus'
import { expression } from './expression'
import { ode } from './ode'
import { field, bar, volumes } from './mesh'
import { fit, interpolate } from './data'
import { spectrum, Complex } from './signals'
import { sample, minimize, linearProgram } from './design'
const vector = (s: string) =>
  valid(
    s
      .trim()
      .split(/[,\s]+/)
      .map((v) => {
        check(v !== '')
        return Number(v)
      }),
  )
const rows = (s: string) =>
  s
    .trim()
    .split(/[;\n]+/)
    .map(vector)
function thin<T>(a: T[], n = 2048) {
  return a.length <= n
    ? a
    : Array.from({ length: n }, (_, i) => a[Math.round(((a.length - 1) * i) / (n - 1))])
}
function compute({ index, inputs: p, method: m }: Book): Record<string, unknown> {
  const spec = presets[index]
  check(spec?.methods.includes(m), 'INVALID METHOD')
  const values: Record<string, number> = {}
  for (const key of Object.keys(spec.inputs))
    if (
      ![
        'A',
        'B',
        'initial',
        'guess',
        'data',
        'cost',
        'f',
        'g',
        'custom',
        'constraint',
        'window',
      ].includes(key)
    ) {
      check(p[key]?.trim())
      values[key] = finite(+p[key])
    }
  const { a, b, n, k, tol, max, x, h, length: L, left, right } = values
  const expr = (s: string) => expression(s, ['x', 'y', 't', 'v'], values)
  const fn = p.f && !p.f.includes(';') ? expr(p.f) : undefined
  const f = (x: number, y = 0) => fn!({ x, t: x, y })
  const curve = (g: (x: number) => number, lo = a, hi = b, num = 120) => {
    check(hi > lo)
    return Array.from({ length: count(num, 10000) + 1 }, (_, i) => {
      const t = i === num ? hi : lo + (i * (hi - lo)) / num
      return [t, g(t)]
    })
  }
  switch (spec.kind) {
    case 'vector': {
      const u = vector(p.A),
        v = vector(p.B)
      return {
        solution: add(u, v),
        difference: sub(u, v),
        scaled: scale(u, values.scale),
        dot: dot(u, v),
        cross: u.length === 3 ? cross(u, v) : null,
        magnitude: norm(u),
        distance: distance(u, v),
        unit: norm(u) ? unit(u) : null,
        angle: norm(u) && norm(v) ? angle(u, v) : null,
        projection: norm(v) ? projection(u, v) : null,
        points: u.length <= 3 ? [u, v, add(u, v)] : [],
      }
    }
    case 'matrix': {
      const r = rows(p.A),
        A = dense(r, true)
      if (m !== 'Operations') {
        const q = factor(r, m)
        return { ...q, matrix: q.left, points: q.diagonal.map((e, i) => [i, e]) }
      }
      const B = dense(rows(p.B), true)
      check(B.rows === A.rows)
      const sv = new SVD(A)
      return {
        matrix: r,
        determinant: determinant(A),
        inverse: sv.rank === A.rows ? inverse(A).to2DArray() : null,
        rank: sv.rank,
        condition: sv.rank === A.rows ? sv.condition : null,
        warnings: sv.rank < A.rows ? ['SINGULAR · NO INVERSE'] : [],
        trace: A.trace(),
        norm: A.norm(),
        symmetric: A.isSymmetric(),
        sum: Matrix.add(A, B).to2DArray(),
        difference: Matrix.sub(A, B).to2DArray(),
        product: A.mmul(B).to2DArray(),
        transpose: A.transpose().to2DArray(),
      }
    }
    case 'linear': {
      const A = rows(p.A),
        r = direct(A, vector(p.B), m)
      return { ...r, matrix: A, points: r.vector.map((y, i) => [i, y]) }
    }
    case 'iterative': {
      const r = rows(p.A),
        A = CSR.from(r)
      if (m === 'CG') spd(dense(r, true))
      return {
        ...iterate(A, vector(p.B), m, {
          guess: vector(p.guess),
          max,
          abs: tol,
          rel: values.relative,
          pre: !!values.pre,
          omega: values.omega,
          positive: true,
        }),
        nnz: A.data.length,
        bytes: A.bytes,
        sparsity: 1 - A.data.length / (A.n * A.m),
        matrix: r,
      }
    }
    case 'root':
      return root(f, a, b, m === 'Fixed' ? 'Fixed point' : m, tol, max)
    case 'system': {
      const g = p.f.split(';').map(expr)
      check(g.length === 2 && vector(p.initial).length === 2)
      return nonlinear(([x, y]) => g.map((z) => z({ x, y })), vector(p.initial), tol, max)
    }
    case 'diff': {
      const g = (v: number) => derivative(f, v, h, m)
      return {
        solution: g(x),
        stepDifference: Math.abs(g(x) - derivative(f, x, h / 2, m)),
        points: curve(f).map(([u, y]) => [u, y, g(u)]),
      }
    }
    case 'integral':
      return { ...integrate(f, a, b, n, m, tol), points: curve(f), warnings: ['Smooth integrands only'] }
    case 'ode': {
      const g = p.f.split(';').map(expr),
        initial = vector(p.initial)
      check(g.length === initial.length && g.length <= 2)
      for (const j of ['m', 'length', 'r', 'c'])
        if (j in values) check(values[j] > 0 || (j === 'c' && index === 8 && values.c === 0))
      const r = ode((t, [y, v]) => g.map((z) => z({ t, y, v })), initial, a, b, values.dt, m, tol)
      return {
        ...r,
        ...(p.f === '-y'
          ? { absoluteError: Math.abs(r.solution[0] - initial[0] * Math.exp(a - b)) }
          : {}),
      }
    }
    case 'field': {
      const r = field(
        m.replace('-', ' '),
        n,
        values.steps,
        values.dt,
        k,
        L,
        left,
        right,
        f,
        values.source,
        tol,
      )
      return {
        ...r,
        points: r.matrix ? r.frames : r.solution.map((v, i) => [(i * L) / n, v]),
        frames: undefined,
      }
    }
    case 'bar': {
      const r = bar(n, values.E, values.area, L, values.load)
      return {
        ...r,
        mesh: undefined,
        stiffness: undefined,
        matrix: r.local,
        points: r.solution.map((v, i) => [(i * L) / n, v]),
      }
    }
    case 'volume': {
      const r = volumes(n, L, k, left, right)
      return {
        ...r,
        cells: undefined,
        faces: undefined,
        flux: r.faces[0].flux,
        points: r.solution.map((v, i) => [r.cells[i].center, v]),
      }
    }
    case 'interpolate':
    case 'fit': {
      const data = rows(p.data)
      check(data.every((r) => r.length === 2))
      const xs = data.map((r) => r[0]),
        lo = Math.min(...xs),
        hi = Math.max(...xs)
      if (spec.kind === 'fit') {
        const { predict, ...r } = fit(data, m, values.degree)
        return {
          ...r,
          points: curve(predict, lo, hi),
          warnings: m === 'Polynomial' && values.degree > 4 ? ['OVERFIT RISK'] : [],
        }
      }
      const g = interpolate(data, m)
      return { solution: g(x), points: curve(g, lo, hi) }
    }
    case 'fft':
      return spectrum(
        Array.from({ length: count(n, 65536) }, (_, i) => f(i / values.fs)),
        values.fs,
        p.window,
        m === 'FFT',
      )
    case 'opt': {
      const c = expr(p.constraint)
      return {
        ...minimize(f, a, b, tol, max, (x) => c({ x }) <= 0, m, values.seed),
        warnings: ['No global guarantee'],
      }
    }
    case 'sample': {
      const r = sample(f, n, a, b, values.seed, m, vector(p.custom)),
        bins = Array.from({ length: 40 }, (_, i) => [r.min + ((i + 0.5) * (r.max - r.min)) / 40, 0])
      for (const [, v] of r.points)
        bins[Math.min(39, Math.floor((40 * (v - r.min)) / (r.max - r.min || 1)))][1]++
      return { ...r, points: bins, warnings: ['Assumed distribution'] }
    }
    case 'lp':
      return { solution: linearProgram(vector(p.cost), rows(p.A), vector(p.B)) }
    case 'sensitivity': {
      const v = vector(p.initial)
      check(v.length === 2)
      const g = gradient(([x, y]) => f(x, y), v, h),
        y = f(v[0], v[1])
      return {
        solution: g,
        normalized: y ? g.map((x, i) => (x * v[i]) / y) : null,
        points: g.map((x, i) => [i, x]),
      }
    }
    case 'complex': {
      const u = vector(p.A),
        v = vector(p.B)
      check(u.length === 2 && v.length === 2)
      const z = new Complex(...(u as [number, number]))
      return { solution: z.div(new Complex(v[0], v[1])), magnitude: z.magnitude, phase: z.phase }
    }
    case 'mesh': {
      count(n, 15)
      const points = [1, 2, 4, 8].map((i) => {
        const N = 2 * n * i,
          start = performance.now(),
          u = field('Heat', N, (N * N) / 2, 0.2 / N ** 2, 1, 1, 0, 0, (x) => Math.sin(Math.PI * x))
        return [
          N,
          Math.abs(u.solution[N / 2] - Math.exp(-0.1 * Math.PI ** 2)),
          performance.now() - start,
        ]
      })
      return { points, errors: points }
    }
    case 'bench': {
      count(n, 256)
      const points = [1, 2, 4].map((i) => {
        const N = i * n,
          A = Matrix.eye(N),
          start = performance.now()
        if (m === 'Dense') {
          const C = A.mmul(A)
          return [N, performance.now() - start, N * N * 8, C.get(0, 0) - 1]
        }
        const S = CSR.from(A.to2DArray()),
          r = S.mv(Array(N).fill(1))
        return [N, performance.now() - start, S.bytes, r[0] - 1]
      })
      return { points, measurements: points }
    }
    default: {
      check(b > a)
      const g = expr(p.g)
      if (m === 'Surface' || m === 'Contour') {
        count(n, 100)
        return {
          matrix: Array.from({ length: n }, (_, j) =>
            Array.from({ length: n }, (_, i) => f(a + (i * (b - a)) / n, a + (j * (b - a)) / n)),
          ),
        }
      }
      const points = curve((x) => x, a, b, n).map(([x]) => {
        try {
          const y = f(x)
          return m === 'Polar'
            ? [y * Math.cos(x), y * Math.sin(x)]
            : m === 'Parametric'
              ? [y, g({ x })]
              : [x, y]
        } catch {
          return [x]
        }
      })
      check(
        points.some((p) => p.length === 2),
        'NO FINITE POINTS',
      )
      return { points }
    }
  }
}
export function solve(job: Book): Result {
  const start = performance.now()
  const base = {
    version: '1.0',
    method: job.method,
    validation: 'NOT VALIDATED',
    assumptions: presets[job.index]?.formula ?? '',
    status: 'COMPLETED',
    points: [],
    matrix: [],
    history: [],
    warnings: [],
    residual: null,
    iterations: 0,
    errorEstimate: null,
    solution: '',
    summary: '',
  }
  try {
    const { points = [], history = [], matrix = [], times, ...details } = compute(job)
    const json = (x: unknown) => JSON.stringify(x, (_, v) => (typeof v === 'number' ? finite(v) : v))
    const summary = json(details).slice(0, 29000)
    const ms = performance.now() - start
    return result.parse({
      ...base,
      ...details,
      ms,
      summary,
      solution: json(details.solution ?? details.best ?? details.peak ?? null).slice(0, 10000),
      points: thin(points as M),
      matrix: thin(matrix as M, 100).map((r) => thin(r, 100)),
      history: thin(history as V),
    })
  } catch (e) {
    const summary = e instanceof Error ? e.message : String(e)
    return {
      ...base,
      summary,
      status: [
        'MAX ITERATIONS REACHED',
        'STAGNATED',
        'DIVERGED',
        'NUMERICAL FAILURE',
        'INFEASIBLE',
        'UNBOUNDED',
      ].includes(summary)
        ? summary
        : 'INVALID INPUT',
      ms: performance.now() - start,
    }
  }
}
