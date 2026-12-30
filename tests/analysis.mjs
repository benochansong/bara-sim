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
  const { fit, interpolate, multilinear, stats } = await core('data'),
    { Complex, spectrum, transform, filter } = await core('signals'),
    { sample, minimize, linearProgram } = await core('design')
  for (const method of ['Linear', 'Lagrange', 'Monotone', 'Spline'])
    near(
      interpolate(
        [
          [0, 0],
          [10, 100],
        ],
        method,
      )(5),
      50,
    )
  near(multilinear([1, 2, 3, 4], [0.5, 0.5]), 2.5)
  near(
    fit(
      [
        [0, 1],
        [1, 3],
        [2, 5],
      ],
      'Linear',
    ).predict(3),
    7,
  )
  near(stats([1, 2, 3]).sampleVariance, 1)
  near(new Complex(3, 4).magnitude, 5)
  near(new Complex(3, 4).div(new Complex(3, 4)).re, 1)
  const x = Array.from({ length: 1024 }, (_, i) => Math.sin((Math.PI * i) / 8)),
    s = spectrum(x, 1024)
  near(s.peak, 64)
  near(s.points[64][1], 1)
  near(transform(transform(x.map((t) => new Complex(t))), true)[3].re, x[3])
  near(spectrum(x.slice(0, 64), 1024, 'Hann', false).peak, 64)
  assert.ok(filter(x, 1024, 10, 'Low').every(Number.isFinite))
  const f = (x) => (x - 3) ** 2 + 2,
    r = minimize(f, 0, 5)
  near(r.solution, 3)
  near(r.best, 2)
  assert.throws(() => minimize(f, 0, 1, 1e-6, 100, () => false))
  near(linearProgram([-1], [[1]], [2]).result, -2)
  assert.throws(() => linearProgram([1], [[1]], [-1]), /INFEASIBLE/)
  assert.throws(() => linearProgram([-1], [[-1]], [1]), /UNBOUNDED/)
  assert.deepEqual(sample(f, 100, 0, 1, 4, 'Normal'), sample(f, 100, 0, 1, 4, 'Normal'))
  console.log('analysis PASS')
} finally {
  await server.close()
}
