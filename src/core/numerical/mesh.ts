import { count, finite, check, type V, type M } from './scalar'
import { CSR, type Entry } from './sparse'
import { iterate } from './iterative'
export type Boundary = {
  side: string
  kind: 'Dirichlet' | 'Neumann' | 'Robin' | 'Periodic' | 'Symmetry' | 'Initial'
  unit: string
  value: (t: number) => number
  coefficient?: number
}
export function boundaries(b: Boundary[], unit: string, t: number) {
  const used = new Set<string>()
  return b.map((x) => {
    check(!used.has(x.side) && x.side.length > 0, 'BOUNDARY CONFLICT')
    used.add(x.side)
    check(x.unit === (x.kind === 'Neumann' ? unit + '/m' : unit), 'BOUNDARY UNIT')
    if (x.kind === 'Robin') check(Number.isFinite(x.coefficient))
    return finite(x.value(t))
  })
}
export function grid(nx: number, ny = 0, nz = 0, L = 1) {
  count(nx)
  check(
    ny >= 0 &&
      nz >= 0 &&
      Number.isInteger(ny) &&
      Number.isInteger(nz) &&
      (!nz || ny) &&
      L > 0 &&
      Number.isFinite(L),
  )
  const X = nx + 1,
    Y = ny + 1,
    Z = nz + 1,
    H = X * Y
  count(H * Z, 150000)
  const nodes: M = [],
    elements: M = []
  for (let z = 0; z < Z; z++)
    for (let y = 0; y < Y; y++)
      for (let x = 0; x < X; x++) {
        const i = nodes.length
        nodes.push([(L * x) / nx, (L * y) / (ny || 1), (L * z) / (nz || 1)])
        if (x < nx && (!ny || y < ny) && (!nz || z < nz)) {
          const face = ny ? [i, i + 1, i + 1 + X, i + X] : [i, i + 1]
          elements.push(nz ? [...face, ...face.map((j) => j + H)] : face)
        }
      }
  return { nodes, elements, measure: (L / nx) * (ny ? L / ny : 1) * (nz ? L / nz : 1) }
}
export function validateMesh(nodes: M, elements: M) {
  check(new Set(nodes.map((x) => x.join(','))).size === nodes.length, 'DUPLICATE NODE')
  for (const e of elements)
    check(
      e.length >= 2 && e.every((i) => Number.isInteger(i) && !!nodes[i]) && new Set(e).size === e.length,
      'DEGENERATE ELEMENT',
    )
}
export function bar(n: number, E: number, A: number, L: number, F: number) {
  check(E > 0 && A > 0)
  count(n, 2000)
  const mesh = grid(n, 0, 0, L),
    k = finite((E * A * n) / L),
    entries: Entry[] = [],
    local = [
      [k, -k],
      [-k, k],
    ]
  for (const e of mesh.elements)
    e.forEach((i, a) => e.forEach((j, b) => entries.push([i, j, local[a][b]])))
  const K = new CSR(n + 1, n + 1, entries)
  const free = new CSR(n + 1, n + 1, [[0, 0, 1], ...K.coo().filter(([i, j]) => i * j !== 0)])
  const b = Array(n + 1).fill(0)
  b[n] = F
  return {
    ...iterate(free, b, 'CG', { positive: true, max: 2 * n + 5 }),
    local,
    stiffness: K.coo(),
    mesh,
  }
}
export function volumes(n: number, L: number, D: number, left: number, right: number) {
  count(n, 2000)
  check(L > 0 && D > 0)
  const h = L / n,
    q = D / h,
    entries: Entry[] = [],
    b = Array(n).fill(0)
  const cells = Array.from({ length: n }, (_, i) => {
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= n) {
        entries.push([i, i, 2 * q])
        b[i] += 2 * q * (j < 0 ? left : right)
      } else entries.push([i, i, q], [i, j, -q])
    }
    return { center: (i + 0.5) * h, volume: h, faces: [i, i + 1] }
  })
  const r = iterate(new CSR(n, n, entries), b, 'CG', { positive: true, max: 2 * n + 5 })
  const faces = Array.from({ length: n + 1 }, (_, i) => ({
    area: 1,
    normal: 1,
    flux: q * ((r.solution[i - 1] ?? left) - (r.solution[i] ?? right)) * (i === 0 || i === n ? 2 : 1),
  }))
  return { ...r, cells, faces }
}
export function field(
  method: string,
  n: number,
  steps: number,
  dt: number,
  k: number,
  L: number,
  left: number,
  right: number,
  init: (x: number, y: number) => number,
  source = 0,
  tol = 1e-8,
) {
  count(n, 500)
  count(steps)
  check(n >= 2 && k > 0 && dt > 0 && L > 0 && tol > 0)
  const two = ['Heat 2D', 'Laplace', 'Poisson'].includes(method),
    steady = ['Laplace', 'Poisson'].includes(method),
    m = n + 1,
    h = L / n,
    r = (k * dt) / h ** 2,
    c = (k * dt) / h,
    N = two ? m * m : m
  check(N * steps <= 5e7, 'MEMORY / WORK LIMIT')
  if (!steady)
    check(['Wave', 'Advection'].includes(method) ? c <= 1 : r <= (two ? 0.25 : 0.5), 'UNSTABLE STEP')
  let u = new Float64Array(N),
    next = u.slice(),
    old = u.slice(),
    residual = 0,
    iterations = 0
  for (let i = 0; i < N; i++) {
    const x = i % m,
      y = Math.floor(i / m)
    u[i] =
      x === 0 ? left : x === n ? right : two && (y === 0 || y === n) ? 0 : finite(init(x * h, y * h))
  }
  old.set(u)
  next.set(u)
  const frames: M = [],
    history: V = []
  for (let j = 0; j < steps; j++) {
    residual = 0
    for (let i = 1; i < N - 1; i++) {
      if (two && (i < m || i >= N - m || i % m === 0 || i % m === n)) continue
      const lap = u[i - 1] + u[i + 1] - 2 * u[i] + (two ? u[i - m] + u[i + m] - 2 * u[i] : 0)
      next[i] = finite(
        steady
          ? u[i] + (lap + (method === 'Poisson' ? source * h * h : 0)) / 4
          : method === 'Wave'
            ? 2 * u[i] - old[i] + (j ? 1 : 0.5) * c * c * lap
            : method === 'Advection'
              ? u[i] - c * (u[i] - u[i - 1])
              : u[i] + r * lap,
      )
      residual = Math.max(residual, Math.abs(next[i] - u[i]))
    }
    ;[old, u, next] = [u, next, old]
    iterations++
    if (j % Math.ceil(steps / 200) === 0) {
      frames.push([j + 1, u[Math.floor(N / 2)]])
      history.push(residual)
    }
    if (steady && residual <= tol) break
  }
  return {
    solution: Array.from(u),
    matrix: two
      ? Array.from({ length: m }, (_, i) => Array.from(u.subarray(i * m, (i + 1) * m)))
      : undefined,
    frames,
    history,
    iterations,
    residual,
    status: steady ? (residual <= tol ? 'CONVERGED' : 'MAX ITERATIONS REACHED') : 'COMPLETED',
  }
}
