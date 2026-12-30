import { type V, check, sub, norm, dot, cross, add, scale, valid } from '../numerical/scalar'
import { Matrix, factor, spd } from '../numerical/matrix'
import { CSR, type Entry } from '../numerical/sparse'
import { iterate } from '../numerical/iterative'
import { validateMesh } from '../numerical/mesh'
import { balance } from '../multiphysics/scheduler'
import { type Config, type Mesh, dofs, xyz, properties, meshSchema } from './model'
import { geometry } from './geometry'
import { element } from './elements'
export function validate(m: Mesh) {
  meshSchema.parse(m)
  if (m.deltaTByElement)
    check(
      m.kind === 'Stress' && m.deltaTByElement.length === m.elements.length,
      'INVALID TEMPERATURE FIELD',
    )
  validateMesh(m.nodes, m.elements)
  const ids = new Set<string>(),
    group = m.nodes.map((_, i) => i),
    root = (i: number) => {
      while (group[i] !== i) i = group[i]
      return i
    }
  check(m.nodes.length > 1 && m.nodes.every((p) => p.length === 3), 'INVALID NODES')
  const dim = xyz(m),
    local = ['Stress', 'Strain', 'Solid'].includes(m.kind) ? dim + 1 : 2
  for (const e of m.elements) {
    check(e.length === local, 'CONNECTIVITY')
    const key = e
      .slice()
      .sort((a, b) => a - b)
      .join('/')
    check(!ids.has(key), 'DUPLICATE ELEMENT')
    ids.add(key)
    for (const i of e) {
      group[root(i)] = root(e[0])
      for (let k = dim; k < 3; k++) check(m.nodes[i][k] === m.nodes[0][k], 'OUT OF PLANE')
    }
  }
  check(
    group.every((_, i) => root(i) === root(0)),
    'DISCONNECTED MESH',
  )
  check(m.elements.length * (local * dofs[m.kind]) ** 2 <= 600000, 'MEMORY LIMIT')
}
function reduction(m: Mesh, c: Config) {
  const d = dofs[m.kind],
    size = m.nodes.length * d,
    u = Array(size).fill(0) as V,
    F = u.slice(),
    fixed = new Set<number>()
  function index([i, k, v, ...rest]: V) {
    check(
      Number.isInteger(i) &&
        m.nodes[i] &&
        Number.isInteger(k) &&
        k >= 0 &&
        k < d &&
        Number.isFinite(v) &&
        !rest.length,
      'INVALID DOF',
    )
    return i * d + k
  }
  for (const row of [...m.locks, ...c.extraLocks]) {
    const j = index(row)
    check(!fixed.has(j) || u[j] === row[2], 'CONFLICTING CONSTRAINT')
    fixed.add(j)
    u[j] = row[2]
  }
  check(fixed.size, 'MISSING SUPPORT')
  for (const row of [...m.loads, ...c.extraLoads]) F[index(row)] += c.factor * row[2]
  const free = u.flatMap((_, i) => (fixed.has(i) ? [] : [i]))
  return { size, u, F, fixed, free, d }
}
function denseMatrix(A: CSR) {
  const a = Matrix.zeros(A.n, A.n)
  for (let i = 0; i < A.n; i++) A.row(i, (j, v) => a.set(i, j, v))
  return a
}
// Check positive pivots without expanding the global sparse matrix.
function verify(A: CSR) {
  const cols = Array.from({ length: A.n }, () => new Map<number, number>()),
    diag = Array(A.n).fill(0)
  for (let i = 0; i < A.n; i++)
    A.row(i, (j, v) => {
      if (j >= i) cols[i].set(j, v)
      if (i === j) diag[i] = v
    })
  let work = 0
  for (let i = 0; i < A.n; i++) {
    const pivot = cols[i].get(i) ?? 0
    check(pivot > 1e-12 * diag[i] && diag[i] > 0, 'SINGULAR STIFFNESS · DOF ' + i)
    cols[i].delete(i)
    for (const [j, v] of cols[i])
      for (const [k, w] of cols[i])
        if (k >= j) {
          check(++work < 2e7, 'FILL LIMIT')
          cols[j].set(k, (cols[j].get(k) ?? 0) - (v * w) / pivot)
        }
    cols[i].clear()
  }
}
function modal(A: CSR, free: V, mass: V, size: number) {
  check(A.n <= 180, 'MODAL LIMIT')
  const w = free.map((i) => 1 / Math.sqrt(mass[i])),
    B = denseMatrix(A)
  for (let i = 0; i < A.n; i++)
    for (let j = i; j < A.n; j++) {
      const v = B.get(i, j) * w[i] * w[j]
      B.set(i, j, v)
      B.set(j, i, v)
    }
  const eig = factor(B.to2DArray(), 'Eigen')
  return eig.diagonal.slice(0, 6).map((lambda, i) => {
    check(lambda > 0, 'RIGID MODE')
    const shape = Array(size).fill(0) as V
    free.forEach((j, k) => (shape[j] = eig.left[k][i] * w[k]))
    return { hz: Math.sqrt(lambda) / (2 * Math.PI), shape: scale(shape, 1 / norm(shape)) }
  })
}
export function solve(
  c: Config,
  m = geometry(c),
  progress: (n: number) => void = (n: number) => void n,
) {
  const start = performance.now()
  properties(c)
  validate(m)
  const { size, u, F, fixed, free, d } = reduction(m, c)
  const map = new Map(free.map((i, j) => [i, j])),
    entries: Entry[] = [],
    mass = Array(size).fill(0) as V
  let totalMass = 0
  const parts = m.elements.map((e, i) => {
    const local = m.deltaTByElement ? { ...c, deltaT: c.deltaT + m.deltaTByElement[i] } : c
    const part = element(m, e, local),
      ids = e.flatMap((i) => Array.from({ length: d }, (_, k) => i * d + k))
    totalMass += part.mass
    ids.forEach((i, a) => {
      F[i] += part.loads[a]
      mass[i] += part.lumped[a]
      ids.forEach((j, b) => {
        const v = (part.K.get(a, b) + part.K.get(b, a)) / 2
        if (v) entries.push([i, j, v])
      })
    })
    return { ids, recover: part.recover }
  })
  progress(30)
  const K = new CSR(size, size, entries),
    rhs = sub(F, K.mv(u)),
    b = free.map((i) => rhs[i])
  let history: V = [],
    modes: { hz: number; shape: V }[] = [],
    method = 'Prescribed'
  if (free.length) {
    const reduced: Entry[] = []
    free.forEach((i, a) =>
      K.row(i, (j, v) => {
        const k = map.get(j)
        if (k !== undefined) reduced.push([a, k, v])
      }),
    )
    const A = new CSR(free.length, free.length, reduced)
    verify(A)
    progress(50)
    method = c.method === 'Auto' ? (A.n <= 220 ? 'Direct' : 'CG') : c.method
    let x: V
    if (method === 'Direct') {
      check(A.n <= 650, 'DIRECT LIMIT')
      x = spd(denseMatrix(A)).solve(Matrix.columnVector(b)).to1DArray()
    } else {
      const r = iterate(A, b, method, { positive: true, pre: true, rel: c.tol, abs: c.tol, max: c.max })
      check(r.status === 'CONVERGED', r.status)
      x = r.solution
      history = r.history
    }
    free.forEach((i, j) => (u[i] = x[j]))
    if (c.modes) modes = modal(A, free, mass, size)
  }
  progress(75)
  const ku = K.mv(valid(u)),
    res = sub(ku, F),
    residual = free.length ? norm(free.map((i) => res[i])) : 0,
    reactions = res.map((v, i) => (fixed.has(i) ? v : 0))
  check(residual <= Math.max(1e-6, c.tol * (1 + norm(F) + norm(ku)) * 10), 'RESIDUAL FAILURE')
  const elements = parts.map((p) => p.recover(p.ids.map((i) => u[i]))),
    energy = elements.reduce((s, r) => s + r.energy, 0)
  let force = [0, 0, 0],
    moment = [0, 0, 0]
  const displacement = m.nodes.map((p, i) => {
    const f = [0, 0, 0]
    for (let j = 0; j < xyz(m); j++) f[j] = F[i * d + j] + reactions[i * d + j]
    force = add(force, f)
    moment = add(moment, cross(p, f))
    if (m.kind === 'Frame') moment[2] += F[i * d + 2] + reactions[i * d + 2]
    return norm(u.slice(i * d, i * d + xyz(m)))
  })
  const vm = elements.map((r) => r.vm),
    maxStress = Math.max(...vm),
    maxDisplacement = Math.max(...displacement)
  const work = 0.5 * dot(u, add(F, reactions))
  return {
    version: '1.0',
    method,
    u,
    F,
    reactions,
    displacement,
    elements,
    modes,
    history,
    residual,
    force,
    moment,
    mass: totalMass,
    energy,
    energyError: c.deltaT || m.deltaTByElement ? null : balance(work, 0, 0, energy),
    maxDisplacement,
    maxStress,
    critical: vm.indexOf(maxStress),
    tip: displacement.indexOf(maxDisplacement),
    bytes: K.bytes,
    nnz: K.data.length,
    ms: performance.now() - start,
  }
}
export type Solution = ReturnType<typeof solve>
