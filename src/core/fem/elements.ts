import { type V, check, dot, sub, scale, norm, add, finite } from '../numerical/scalar'
import { Matrix, inverse, determinant, factor } from '../numerical/matrix'
import { type Config, type Mesh, xyz, dofs, properties } from './model'
export function shape(local: V) {
  return [1 - local.reduce((a, b) => a + b, 0), ...local]
}
export function mises([x, y, z, a, b, c]: V) {
  return finite(
    Math.sqrt(((x - y) ** 2 + (y - z) ** 2 + (x - z) ** 2) / 2 + 3 * (a * a + b * b + c * c)),
  )
}
function principal([x, y, z, a, b, c]: V) {
  const r = factor(
    [
      [x, a, c],
      [a, y, b],
      [c, b, z],
    ],
    'Eigen',
  )
  return { principal: r.diagonal, directions: r.left, shearMax: (r.diagonal[2] - r.diagonal[0]) / 2 }
}
const mul = (a: Matrix, b: V) => a.mmul(Matrix.columnVector(b)).to1DArray()
export function element(m: Mesh, e: V, c: Config) {
  const dim = xyz(m),
    d = dofs[m.kind],
    nodes = e.map((i) => m.nodes[i].slice(0, dim)),
    size = e.length * d
  const { E, A, I, nu, rho } = c,
    G = properties(c).G,
    thermal = c.alpha * c.deltaT
  const distances = nodes.flatMap((a, i) => nodes.slice(i + 1).map((b) => norm(sub(a, b))))
  const L = Math.max(...distances),
    aspect = L / Math.min(...distances)
  check(L > 0 && Number.isFinite(aspect), 'ZERO LENGTH')
  let volume = A * L,
    jacobian = L,
    transform = Matrix.eye(size),
    local = Matrix.zeros(size, size),
    heat = Array(size).fill(0) as V,
    distributed = heat.slice(),
    B = Matrix.zeros(1, size),
    D = new Matrix([[E]]),
    free = [thermal]
  if (e.length === 2) {
    const axis = scale(sub(nodes[1], nodes[0]), 1 / L)
    if (m.kind === 'Frame') {
      const [x, y] = axis
      const R = new Matrix([
        [x, y, 0],
        [-y, x, 0],
        [0, 0, 1],
      ])
      transform.setSubMatrix(R, 0, 0)
      transform.setSubMatrix(R, 3, 3)
      B = new Matrix([[-1 / L, 0, 0, 1 / L, 0, 0]])
      const q = c.q * c.factor
      distributed = [0, (q * L) / 2, (q * L * L) / 12, 0, (q * L) / 2, (-q * L * L) / 12]
      // Two-point Gauss integration of cubic Hermite curvature products.
      for (const xi of [-1 / Math.sqrt(3), 1 / Math.sqrt(3)]) {
        const s = (xi + 1) / 2,
          t = new Matrix([
            [0, (12 * s - 6) / L ** 2, (6 * s - 4) / L, 0, (6 - 12 * s) / L ** 2, (6 * s - 2) / L],
          ])
        local.add(
          t
            .transpose()
            .mmul(t)
            .mul((E * I * L) / 2),
        )
      }
    } else B = new Matrix([[...scale(axis, -1 / L), ...scale(axis, 1 / L)]])
  } else {
    const solid = dim === 3,
      plane = m.kind === 'Stress'
    const J = new Matrix(nodes.map((p) => [1, ...p]))
    jacobian = determinant(J)
    check(jacobian > 1e-12 * L ** dim, 'INVERTED OR DEGENERATE')
    volume = solid ? jacobian / 6 : (jacobian * c.thickness) / 2
    const gradients = inverse(J),
      lambda = plane ? (E * nu) / (1 - nu * nu) : (E * nu) / ((1 + nu) * (1 - 2 * nu)),
      n = solid ? 6 : 3
    D = Matrix.zeros(n, n)
    B = Matrix.zeros(n, size)
    for (let i = 0; i < dim; i++)
      for (let j = 0; j < dim; j++) D.set(i, j, lambda + (i === j ? 2 * G : 0))
    for (let i = dim; i < n; i++) D.set(i, i, G)
    for (let i = 0; i < e.length; i++) {
      for (let j = 0; j < dim; j++) B.set(j, i * d + j, gradients.get(j + 1, i))
      for (let j = 0; j < n - dim; j++) {
        const k = (j + 1) % dim
        B.set(dim + j, i * d + j, gradients.get(k + 1, i))
        B.set(dim + j, i * d + k, gradients.get(j + 1, i))
      }
    }
    free = Array.from({ length: n }, (_, i) =>
      i >= dim ? 0 : thermal * (m.kind === 'Strain' ? 1 + nu : 1),
    )
  }
  const BtD = B.transpose().mmul(D).mul(volume)
  local.add(BtD.mmul(B))
  heat = mul(BtD, free)
  const T = transform.transpose(),
    K = T.mmul(local).mmul(transform),
    mass = rho * volume
  const loads = mul(T, add(heat, distributed)),
    lumped = Array(size).fill(mass / e.length) as V
  for (let i = 0; i < e.length; i++) {
    if (m.kind === 'Frame') lumped[i * d + 2] = (mass * L ** 2) / 24
    loads[i * d + (dim === 1 ? 0 : 1)] -= (mass / e.length) * c.gravity * c.factor
  }
  function recover(u: V) {
    const a = mul(transform, u),
      strain = mul(B, a),
      elastic = sub(strain, free),
      s = mul(D, elastic)
    let axial = 0,
      moment = 0,
      shear = 0,
      energy = 0.5 * dot(elastic, s) * volume
    let stress: V
    if (e.length === 2) {
      axial = s[0] * A
      if (m.kind === 'Frame') {
        const end = sub(sub(mul(local, a), heat), distributed)
        moment = Math.abs(end[2]) > Math.abs(end[5]) ? -end[2] : end[5]
        shear = end[1]
        const flex = a.slice()
        flex[0] = flex[3] = 0
        energy += 0.5 * dot(flex, mul(local, flex))
      }
      const bending = (moment * c.depth) / (2 * I)
      stress = [s[0] + (s[0] * bending >= 0 ? bending : -bending), 0, 0, 0, 0, 0]
    } else if (dim === 2) {
      const z = m.kind === 'Strain' ? nu * (s[0] + s[1]) - E * thermal : 0
      stress = [s[0], s[1], z, s[2], 0, 0]
      if (m.kind === 'Strain')
        energy =
          0.5 *
          ((strain[0] - thermal) * s[0] +
            (strain[1] - thermal) * s[1] -
            thermal * z +
            strain[2] * s[2]) *
          volume
    } else stress = s
    const vm = mises(stress)
    return {
      strain,
      thermal,
      stress,
      vm,
      energy: finite(energy),
      density: energy / volume,
      axial,
      moment,
      shear,
      aspect,
      jacobian,
      volume,
      fos: c.grade < 6 && vm > 1e-6 && c.yieldPa ? c.yieldPa / vm : null,
      ...principal(stress),
    }
  }
  return { K, loads, lumped, mass, recover }
}
