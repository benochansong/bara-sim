import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
})
try {
  const load = (name) => server.ssrLoadModule('/src/modules/' + name + '.ts')
  const { schema, blank } = await server.ssrLoadModule('/src/core/project/model.ts')
  const near = (a, b, t = 1e-6) => assert(Math.abs(a - b) <= t, a + ' ≠ ' + b)
  const core = (n) => server.ssrLoadModule('/src/core/numerical/' + n + '.ts')
  const v = await core('scalar'),
    { direct, dense, determinant, inverse, factor } = await core('matrix'),
    { iterate } = await core('iterative'),
    { CSR } = await core('sparse')
  const a = [1, 2, 3],
    b = [4, 5, 6],
    A = [
      [2, 1],
      [1, 3],
    ],
    B = [5, 10],
    S = CSR.from(A)
  assert.deepEqual(v.add(a, b), [5, 7, 9])
  near(v.dot(a, b), 32)
  assert.deepEqual(v.cross(a, b), [-3, 6, -3])
  assert.throws(() => v.unit([0, 0]))
  near(determinant(dense(A)), 5)
  near(inverse(dense(A)).get(0, 0), 0.6)
  for (const method of ['LU', 'QR', 'Cholesky', 'Eigen', 'SVD']) near(factor(A, method).residual, 0)
  assert.deepEqual(
    factor(
      [
        [2, 0],
        [0, 5],
      ],
      'Eigen',
    ).diagonal,
    [2, 5],
  )
  for (const method of ['LU', 'QR', 'Cholesky', 'Gaussian', 'Gauss-Jordan'])
    near(v.distance(direct(A, B, method).solution, [1, 3]), 0)
  for (const method of ['Jacobi', 'Gauss-Seidel', 'SOR', 'CG', 'BiCGSTAB', 'GMRES'])
    for (const pre of [true, false]) {
      const r = iterate(S, B, method, { positive: true, pre })
      assert.equal(r.status, 'CONVERGED')
      near(r.residual, 0)
    }
  assert.deepEqual(S.times(S).mv([1, 0]), [5, 5])
  assert.deepEqual(S.plus(S).mv([1, 0]), [4, 2])
  assert.equal(S.csc().ptr[2], 4)
  assert.throws(
    () =>
      direct(
        [
          [1, 1],
          [2, 2],
        ],
        [1, 2],
      ),
    /NON UNIQUE/,
  )
  assert.throws(
    () =>
      direct(
        [
          [1, 1],
          [2, 2],
        ],
        [1, 3],
      ),
    /INCONSISTENT/,
  )
  assert.throws(() => new CSR(1e8, 1, []))
  assert.throws(() =>
    factor(
      [
        [1, 3],
        [3, 1],
      ],
      'Cholesky',
    ),
  )
  assert.equal(
    iterate(
      CSR.from([
        [1, 3],
        [3, 1],
      ]),
      B,
      'Jacobi',
    ).status,
    'DIVERGED',
  )
  console.log('linear PASS')
} finally {
  await server.close()
}
