import { Vector3 as Vec } from 'three'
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

  const { example, create } = await load('robotics/examples'),
    { RobotEngine } = await load('robotics/engine'),
    { fk, ik, limit, path, cloud } = await load('robotics/kinematics'),
    { drive } = await load('robotics/navigation'),
    { compile, VM } = await load('robotics/program')
  const { Automation } = await load('electrical/automation'),
    { Factory } = await load('industrial/Factory'),
    { Motion } = await load('mechanical/Motion')
  const r = create('Custom arm').robot
  near(fk(r).p.x, 2)
  near(fk(r).p.y, 0)
  near(fk(r, [90, 0]).p.y, 2)
  near(fk(r, [90, 0]).p.x, 0)
  assert(!ik(r, new Vec(2.1, 0, 0)))
  near(limit(r.joints[0], 999), 170)
  assert.equal(cloud(r).length, 800)
  for (const name of ['Six-axis', 'Cartesian', 'SCARA']) {
    const v = create(name).robot,
      a = fk(v, v.points[0].q),
      q = ik(v, a.p, undefined, a.rot)
    assert(q, name)
    near(fk(v, q).p.distanceTo(a.p), 0, 0.00021)
  }
  near(drive(10, 10, 0.1, 0.5).v, 1)
  near(drive(10, 10, 0.1, 0.5).w, 0)
  near(drive(-10, 10, 0.1, 0.5).v, 0)
  near(drive(-10, 10, 0.1, 0.5).w, 4)
  const cart = create('Cartesian').robot
  for (const row of path(cart, [0, 0, 0], [1, 1, 0], undefined, true).rows) near(row[0], row[1])
  assert.throws(() => compile('eval(x)'))
  assert.throws(() => compile('LOOP 999999\nENDLOOP'))
  const vm = new VM(compile('LOOP 2\nWAIT 1\nENDLOOP'))
  let waits = 0
  for (let i = 0; i < 6; i++) if (vm.next({}, {})[0] === 'WAIT') waits++
  assert.equal(waits, 2)
  function run(p, steps = 2400) {
    const robot = new RobotEngine(),
      rt = {
        project: p,
        robot,
        electrical: new Automation(),
        factory: new Factory(),
        motion: new Motion(),
      }
    for (let k = 0; k < steps; k++) {
      const design = rt.electrical.run(p, 1 / 60, rt)
      rt.factory.step(design, 1 / 60, rt.motion)
      robot.step(design, 1 / 60, rt)
    }
    return rt
  }
  near([...run(example(7), 1).robot.states.values()][0].rays[15], 1.5)
  assert([...run(example(2), 1).robot.states.values()][0].vision.length)
  const blocked = example(8)
  blocked.objects.push(create('Obstacle', [4, 0.5, 0]))
  assert.equal([...run(blocked, 5).robot.states.values()][0].fault, 'Blocked')
  const start = performance.now()
  for (let i = 0; i < 12; i++) {
    const p = schema.parse(JSON.parse(JSON.stringify({ ...blank(), ...example(i) }))),
      rt = run(p),
      a = [...rt.robot.states.values()]
    console.log(
      i,
      a.map((s) => s.fault || s.done),
      rt.electrical.error,
    )
    assert(
      a.every((s) => s.done && !s.fault),
      String(i),
    )
    if (i === 2) {
      near([...rt.robot.cargo.values()][0].x, 0.85, 0.001)
      assert(!a[0].held)
    }
    if (i === 9) assert(a[1].idle > 0)
    if (i === 10) assert(rt.electrical.plc.memory['I0.3'])
  }
  console.log('12 robotics presets × 2400 steps ms', Math.round(performance.now() - start))
  const p = example(2)
  p.objects[1].position = [5, 5, 5]
  const miss = run(p).robot
  assert.equal(miss.cargo.size, 0)
  assert.equal([...miss.states.values()][0].fault, 'Grip miss')
  p.objects.push(create('Obstacle', [0, 1.5, 0]))
  assert.match([...run(p, 2).robot.states.values()][0].fault, /Collision/)
  console.log('Robotics PASS')
} finally {
  await server.close()
}
