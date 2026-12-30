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
  const { root, derivative, nonlinear, jacobian, integrate, hessian } = await core('calculus'),
    { ode, scheduledODE, daeStep } = await core('ode'),
    { expression } = await core('expression')
  for (const m of ['Bisection', 'Newton', 'Secant', 'Brent'])
    near(root((x) => x * x - 2, 0, 2, m).solution, Math.SQRT2)
  near(root((x) => Math.cos(x) - x, 0, 1, 'Fixed point').solution, 0.739085)
  assert.throws(() => root((x) => x * x + 1, 0, 1))
  assert.throws(() => root((x) => x * x - 1, 1, 0, 'Newton'))
  near(nonlinear(([x, y]) => [x * x - 4, y - x], [1, 1]).solution[1], 2)
  near(jacobian(([x, y]) => [x * y], [2, 3])[0][0], 3)
  near(hessian(([x]) => x * x, [2])[0][0], 2)
  near(
    derivative((x) => x * x, 3),
    6,
  )
  for (const m of ['Simpson', 'Adaptive', 'Gaussian'])
    near(integrate((x) => x * x, 0, 1, 10, m).solution, 1 / 3)
  assert.throws(() => integrate((x) => x, 0, 1, 3))
  const f = (t, [y]) => [-y],
    run = (m) => ode(f, [1], 0, 1, 0.1, m).solution[0]
  near(run('RK4'), 1 / Math.E)
  near(run('Euler'), 0.9 ** 10)
  assert.ok(Math.abs(run('Euler') - 1 / Math.E) > Math.abs(run('RK4') - 1 / Math.E))
  near(ode(f, [1], 0, 1, 1, 'Adaptive', 1e-10).solution[0], 1 / Math.E)
  near(ode((t, [x]) => [-100 * x], [1], 0, 0.1, 0.1, 'Implicit').solution[0], 1 / 11)
  near(
    daeStep(
      [1],
      [1],
      0.1,
      (_, z) => [-z[0]],
      ([x], [z]) => [x - z],
    ).solution[0],
    1 / 1.1,
  )
  const { Scheduler } = await server.ssrLoadModule('/src/core/multiphysics/scheduler.ts'),
    s = new Scheduler()
  let y
  s.register(scheduledODE('decay', f, [1], (v) => (y = v[0])))
  s.advance(1)
  near(y, 1 / Math.E)
  near(expression('-x^2+sin(pi/2)')({ x: 2 }), -3)
  for (const x of ['x;alert(1)', 'y', 'constructor(3)', '2**4', '('.repeat(50) + 'x' + ')'.repeat(50)])
    assert.throws(() => expression(x))
  console.log('calculus PASS')
} finally {
  await server.close()
}
