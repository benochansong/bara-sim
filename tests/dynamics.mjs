import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
})
try {
  const core = (n) => server.ssrLoadModule('/src/core/' + n + '.ts')
  const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b)

  const { example, dynamics } = await core('dynamics/model')
  const { modes, transient, traceCSV } = await core('dynamics/transient')
  const single = { ...example(1), damping: 0, rate: 2048 }
  const r = transient(single),
    omega = Math.sqrt(1000)
  near(r.modal[0].hz, omega / (2 * Math.PI))
  near(r.loss, 0)
  near(r.error, 0)
  for (const [i, t] of r.time.entries()) near(r.x[i], 0.002 * Math.cos(t * omega), 3e-6)
  assert.equal(traceCSV(r).split('\n').length, r.time.length + 1)
  const twin = {
    ...example(2),
    stages: [
      { mass: 1, stiffness: 1000 },
      { mass: 1, stiffness: 1000 },
    ],
  }
  const pair = modes(twin)
  near(pair[0].w ** 2, 500 * (3 - Math.sqrt(5)))
  near(pair[1].w ** 2, 500 * (3 + Math.sqrt(5)))
  for (const c of [
    example(1),
    example(2),
    example(3),
    { ...example(3), stages: [...example(3).stages, ...example(3).stages] },
  ]) {
    const a = transient(c)
    near(a.error, 0)
    assert.ok(a.loss > 0)
    near(
      a.modal.reduce((s, m) => s + m.fraction, 0),
      1,
    )
    for (const p of a.modal)
      for (const q of a.modal)
        near(
          p.shape.reduce((s, v, j) => s + v * q.shape[j] * c.stages[j].mass, 0),
          p === q ? 1 : 0,
        )
  }
  assert.throws(() => transient({ ...single, drive: 'sine', frequency: 1000 }), /RATE/)
  assert.throws(() => dynamics.parse({ ...single, sensor: 3 }))
  const { blank, schema } = await core('project/model')
  const old = blank()
  delete old.dynamics
  assert.deepEqual(schema.parse(old).dynamics, example(2))
  console.log(
    'STEP 20 PASS',
    modes(example(2)).map((m) => m.hz),
  )
  {
    const { transfer, sweep } = await core('dynamics/harmonic')
    const c = example(1),
      m = modes(c),
      f = m[0].hz
    near(transfer(c, m, 0).gain, 1e-4, 1e-12)
    near(transfer(c, m, f).gain, 1 / (2 * c.damping * 10000), 1e-12)
    near(transfer(c, m, f).phase, -90)
    const base = { ...c, harmonic: { ...c.harmonic, base: true } }
    near(transfer(base, m, 0).gain, 1)
    near(transfer(base, m, f).gain, Math.hypot(1, 2 * c.damping) / (2 * c.damping))
    near(transfer(base, m, f * Math.SQRT2).gain, 1)
    const a = example(2)
    near(
      transfer({ ...a, source: 0 }, modes(a), 4).gain,
      transfer({ ...a, sensor: 0 }, modes(a), 4).gain,
      1e-12,
    )
    assert.throws(() => sweep(single, m), /POLE/)
    assert.throws(() => sweep({ ...c, harmonic: { ...c.harmonic, start: 30 } }, m), /RANGE/)

    console.log('STEP 21 PASS')
  }
} finally {
  await server.close()
}
