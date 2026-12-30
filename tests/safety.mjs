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

  const { SafetyEngine, score, guarded, assess, leq, props } = await load('safety/engine')
  const { prop, example } = await load('safety/examples'),
    {
      rule,
      job,
      training,
      workers,
      hazards,
      ppe,
      guards,
      fire,
      construction,
      other,
      lifting,
      electric,
    } = await load('safety/catalog')
  const { safetyModel } = await load('safety/view'),
    { ghs, sds, loto, points } = await load('safety/lessons')
  const { printable, report, csv } = await load('safety/report')
  assert.equal(score(4, 5), 20)
  assert.equal(score(2, 5), 10)
  assert.equal(score(5, 5, 3), 9)
  near(
    leq([
      { db: 80, hours: 1 },
      { db: 90, hours: 1 },
    ]),
    87.4036269,
  )
  for (const k of [
    ...workers,
    ...hazards,
    ...ppe,
    ...guards,
    ...fire,
    ...construction,
    ...lifting,
    ...electric,
    ...other,
  ])
    assert(safetyModel(prop(k)).children.length)
  for (let i = 0; i <= 15; i++) {
    const { p, selected } = example(i)
    const scene = schema.parse(JSON.parse(JSON.stringify(p))),
      e = new SafetyEngine()
    assert(safetyModel(selected).getObjectByName('risk'))
    for (let j = 0; j < 800; j++) e.step(scene, 1 / 60)
    if (i === 7) {
      assert.equal(e.sample(scene).Evacuated, 2)
      assert(e.sample(scene)['Evacuation s'] > 0)
    }
    if ([0, 1, 3, 4, 15].includes(i)) assert(e.latched, 'hazard ' + i)
    if (i === 10 || i === 2) assert(!e.latched)
  }
  const { p, selected } = example(0),
    w = p.objects[0]
  w.safety.ppe = [...ppe]
  assert.equal(assess(p).Hazards, 1)
  const g = prop('Interlocked Guard', selected.position, selected.id)
  p.objects.push(g)
  assert(guarded(selected, props(p)))
  const e = new SafetyEngine()
  g.safety.open = true
  e.step(p, 0.1)
  assert(e.latched)
  g.safety.open = false
  e.step(p, 0.1)
  assert(e.latched)
  const barrier = new SafetyEngine()
  for (let i = 0; i < 300; i++) barrier.step(p, 1 / 60)
  assert.equal(barrier.workers.get(w.id).status, 'Barrier')
  assert(!barrier.latched)
  const restart = new SafetyEngine()
  restart.step(p, 0.1)
  assert(!restart.latched)
  p.training.emergency = true
  restart.step(p, 0.1)
  p.training.emergency = false
  restart.step(p, 0.1)
  assert(restart.latched)
  const blocked = example(7).p
  blocked.objects.find((o) => o.kind === 'Emergency Exit').safety.open = true
  const fireEngine = new SafetyEngine()
  fireEngine.step(blocked, 0.05)
  assert([...fireEngine.workers.values()].every((w) => w.blocked))
  selected.safety.after = 2
  selected.safety.found = true
  assert.equal(assess(p)['Residual score'], 10)
  assert.equal(assess(p).Missed, 0)
  p.training.jobs.push(job.parse({ step: 'Test', equipment: selected.id }))
  p.training.rules.push(rule.parse({ country: 'KR' }))
  assert.equal(p.training.rules[0].status, 'Review required')
  assert(!rule.safeParse({ status: 'Verified' }).success)
  assert.equal(sds.length, 16)
  assert.equal(ghs.length, 9)
  assert.equal(points.length, 6)
  assert.equal(loto.length, 7)
  assert(!training.safeParse({ matrix: 7 }).success)
  const old = blank()
  delete old.training
  assert(schema.parse(old).training)
  p.name = '<script>bad()</script>'
  p.training.goal = '=2+2'
  const r = report(p, e),
    html = printable(r, '')
  assert(html.includes('Virtual training only'))
  assert(!html.includes('<script>'))
  assert(csv(r).includes("'=2+2"))
  const test = example(14).p
  for (let i = 0; i < 100; i++) test.objects.push(prop('Factory Worker', [0, 0, 0]))
  const perf = new SafetyEngine(),
    start = performance.now()
  for (let i = 0; i < 600; i++) perf.step(test, 1 / 60)
  console.log(
    'Safety PASS',
    perf.workers.size,
    'workers × 600 steps ms',
    Math.round(performance.now() - start),
  )
} finally {
  await server.close()
}
