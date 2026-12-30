import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: 'custom',
})
try {
  const load = (path) => server.ssrLoadModule('/src/' + path + '.ts')
  const { Physics, ready } = await load('core/physics/Physics')
  await ready
  const { experiment } = await load('core/physics/experiments')
  const { blank, make, schema, joints, shapes, bodies } = await load('core/project/model')
  function simulate(objects, steps, apply = () => {}) {
    const p = schema.parse(JSON.parse(JSON.stringify({ ...blank(), objects }))),
      ph = new Physics(p)
    try {
      apply(ph)
      for (let i = 0; i < steps; i++) ph.step(1 / 60, true)
      return objects.map((o) => ph.sample(o.id))
    } finally {
      ph.free()
    }
  }
  const drop = simulate(experiment(0), 30)[0]
  assert(Math.abs(drop['Y m'] - 3.774) < 0.03)
  const hit = simulate(experiment(0), 70)[0]
  assert(hit.Collisions > 0 && Math.abs(hit['First hit s'] - 0.958) < 0.04)
  const [a, b] = simulate(experiment(3), 65)
  assert(a['Momentum X kg m/s'] < 0 && Math.abs(a['Momentum X kg m/s'] + b['Momentum X kg m/s']) < 0.01)
  const [c, d] = simulate(experiment(1), 65)
  assert(Math.abs(c['Momentum X kg m/s'] + d['Momentum X kg m/s'] + 2) < 0.05)
  function applied(mass, mode) {
    let o = make('Box')
    Object.assign(o.physics, { mass, gravityScale: 0, force: [10, 0, 0], torque: [0, 0, 1] })
    return simulate([o], 60, (ph) => ph.apply(o.id, mode))[0]
  }
  assert(Math.abs(applied(2, 'Force')['Speed m/s'] - 5) < 0.02)
  assert(Math.abs(applied(1, 'Impulse')['Speed m/s'] - 10) < 0.02)
  assert(applied(1, 'Torque impulse')['Angular rad/s'] > 1)
  let rotor = experiment(4)
  assert(simulate(rotor, 30, (ph) => ph.apply(rotor[0].id, 'Torque'))[0]['Angular rad/s'] > 1)
  const ramp = experiment(2),
    slide = simulate(ramp, 45)[0]
  ramp[0].physics.friction = 2
  assert(simulate(ramp, 45)[0]['X m'] < slide['X m'])
  for (const joint of joints) {
    const pair = experiment(4)
    pair[0].physics.joint = joint
    simulate(pair, 3, (ph) => assert.equal(ph.world.impulseJoints.len(), 1))
  }
  for (const shape of shapes) {
    const o = make('Box')
    o.physics.shape = shape
    simulate([o], 2)
  }
  for (const body of bodies) {
    const o = make('Box', [0, 5, 0])
    o.physics.body = body
    o.physics.velocity = [1, 0, 0]
    const x = simulate([o], 30)[0]['X m']
    assert(Math.abs(x - (body === 'Static' ? 0 : 0.5)) < 0.03)
  }
  console.log('Physics OK', drop['Y m'], hit['First hit s'], a['Momentum X kg m/s'])
  const { mechanicalLab, Motion, calc, belt } = await load('modules/mechanical/Motion')
  const { parts } = await load('modules/mechanical/catalog')
  const { mechanical, linkage, animatePart } = await load('modules/mechanical/models')
  const { dispose } = await load('core/rendering/geometry')
  for (const k of parts) {
    const o = make(k),
      n = mechanical(o)
    animatePart(n, o, 1)
    dispose(n)
  }
  for (let i = 0; i < 5; i++) {
    const pair = mechanicalLab(i),
      motion = new Motion()
    for (let j = 0; j < 120; j++) motion.step(pair, 1 / 60)
    const s = motion.sample(pair[0]),
      other = pair[1] && motion.sample(pair[1])
    if (!i) {
      assert.equal(s.RPM, 30)
      assert.equal(other.RPM, -15)
      assert.equal(other['Torque Nm'], 20)
    }
    if (i === 1) {
      assert.equal(other.RPM, 20)
      assert(belt(...pair).length > 8)
    }
    if (i === 2) {
      assert.equal(other.RPM, 180)
      assert.equal(s['Torque Nm'], 6)
    }
    if (i === 4) assert.equal(s.RPM, other.RPM)
    schema.parse(JSON.parse(JSON.stringify({ ...blank(), objects: pair })))
  }
  for (let a = 0; a < 6; a += 0.1)
    for (const four of [true, false]) {
      const { u, b } = linkage(a, 2, four)
      assert(Math.abs(u.distanceTo(b) - 2) < 1e-6)
    }
  assert(Math.abs(calc(60, 10, 1, 2, 20, 40, 1)['Power W'] - 20 * Math.PI) < 1e-6)
  console.log('Mechanical OK', parts.length)
  const { factoryLab, Factory, effectiveness } = await load('modules/industrial/Factory')
  const { equipment } = await load('modules/industrial/catalog')
  const { industrial } = await load('modules/industrial/models')
  for (const k of equipment) dispose(industrial(make(k)))
  function factoryRun(i, custom = () => {}, seconds = 30) {
    const p = schema.parse(JSON.parse(JSON.stringify({ ...blank(), objects: factoryLab(i) }))),
      f = new Factory(),
      m = new Motion()
    p.factory.interval = i === 0 ? 0.25 : 1.2
    p.factory.mixed = true
    custom(p)
    for (let j = 0; j < 60 * seconds; j++) {
      m.step(p.objects, 1 / 60)
      f.step(p, 1 / 60, m)
    }
    return { f, p, stats: f.sample(p, p.objects[0].id) }
  }
  const slow = factoryRun(0, (p) => (p.objects[1].equipment.speed = 0.5)),
    fast = factoryRun(0)
  console.log('Conveyor', slow.f.output, fast.f.output)
  assert(fast.f.output > slow.f.output && slow.f.output > 0)
  assert(factoryRun(1).f.output < factoryRun(1, (p) => (p.objects[3].equipment.cycle = 0.4)).f.output)
  const sorting = factoryRun(2)
  assert(sorting.f.rejected > 0 && sorting.f.rejected < sorting.f.sorted)
  assert(sorting.f.machines.get(sorting.p.objects.at(-1).id).count > 0)
  for (const [sensor, threshold] of [
    ['Weight', 1.2],
    ['Photoelectric', 0.4],
    ['Proximity', 0],
  ])
    assert(
      factoryRun(2, (p) => Object.assign(p.objects[4].equipment, { sensor, threshold })).f.rejected > 0,
    )
  const transfer = factoryRun(
    3,
    (p) => {
      for (const o of p.objects) o.equipment.inlet = o.equipment.outlet = 0
    },
    4,
  )
  const states = Array.from(transfer.f.machines.values())
  assert(Math.abs(states[0].volume - 250) < 1e-6 && Math.abs(states[2].volume - 650) < 1e-6)
  assert.equal(states[3].pressure, 250)
  assert.equal(factoryRun(4).f.machines.size, 7)
  assert(factoryRun(4).stats['Downtime s'] > 21)
  assert.equal(factoryRun(0, (p) => (p.factory.emergency = true)).f.output, 0)
  assert.equal(effectiveness(8, 2, 20, 10, 1)['OEE %'], 30)
  let drive = factoryRun(0, (p) => {
    let motor = make('Industrial Motor')
    motor.drive.rpm = 1450
    p.objects.push(motor)
    p.objects[1].equipment.motor = motor.id
  })
  assert(drive.f.output > 0)
  console.log(
    'Industrial OK',
    equipment.length,
    sorting.f.output,
    states.map((s) => s.volume),
  )
} finally {
  await server.close()
}
