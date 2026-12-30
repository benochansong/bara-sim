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

  const { example } = await load('aviation/design'),
    { AviationEngine } = await load('aviation/engine'),
    { TransportEngine } = await load('transportation/engine'),
    { weight, twr, aero, pack, km, minutes, business, polar } = await load('aviation/physics')
  near(weight(2000), 19620)
  near(aero(1.225, 50, 10, 0.8, 0.04).lift, 12250)
  near(twr(24000, 20000), 1.2)
  near(minutes(100, 200), 30)
  near(km(180, 20), 60)
  near(pack(100, 250), 400)
  near((await load('electrical/calculations')).kWh(200000, 360), 20)
  const c = example(4).objects[0].air.plane,
    b = business(blank().sky.market, c)
  near(b.passengers, 60)
  near(b.revenue, 6000000)
  assert(polar(c, 40).cl < polar(c, 12).cl)
  const start = performance.now()
  for (let i = 0; i < 18; i++) {
    const p = schema.parse(JSON.parse(JSON.stringify(example(i)))),
      e = new AviationEngine(),
      transport = new TransportEngine()
    for (let j = 0; j < 5000; j++) {
      if (p.mobility.requests.length) transport.step(p, 0.04)
      e.step(p, 0.04, { transport })
      for (const set of e.slots.values()) assert(set.size <= (i === 11 ? 3 : 1))
    }
    for (const s of e.states.values()) {
      console.log(
        i,
        s.fault || s.phase,
        Math.round(s.pos.y),
        Math.round(s.distance),
        s.done,
        s.finish,
        s.transfer,
      )
      assert(!s.fault, s.fault)
      if (i === 3) near(s.pos.y, 10, 0.01)
      if (i === 11) assert.equal(s.phase, 'Complete')
      else if (i >= 4) {
        assert(s.done && s.pos.y === 0)
        assert(s.log.Takeoff && s.log.Transition && s.log.Landing)
        assert(s.grid >= 0)
      }
      if (s.c.inbound) {
        const [j, k] = transport.jobs
        assert(
          j.finish <= s.depart && s.arrival <= k.time && k.finish === s.finish && k.status === 'Done',
        )
      }
      assert(s.energy >= 0 && s.energy <= s.plan.usable + 1e-8)
      near(
        Object.values(s.log).reduce((a, x) => a + x.kWh, 0),
        s.spent,
      )
    }
  }
  for (const [key, value] of Object.entries({
    maintenance: true,
    people: 5,
    cargoKg: 600,
    soc: 15,
    destination: 'unknown',
  })) {
    const p = example(4),
      e = new AviationEngine()
    p.objects[0].air.plane[key] = value
    e.step(p, 0.02)
    assert([...e.states.values()][0].fault)
  }
  const { assign } = await load('aviation/engine'),
    q = example(4),
    v = q.objects[0].air.plane
  v.mode = 'Hover'
  assert(assign(q, v))
  assert(!assign(q, { ...v, people: 5 }))
  v.maintenance = true
  assert(!assign(q, v))
  const { create } = await load('aviation/design')
  const drone = example(3),
    aircraft = drone.objects[0],
    engine = new AviationEngine()
  drone.objects.push(create('Rotor', [1, 0, 1], {}, aircraft.id))
  Object.assign(aircraft.air.plane, {
    mode: 'Manual',
    rudder: 10,
    aileron: 10,
    elevator: 5,
    climbMS: 2,
    throttle: 0.1,
  })
  for (let j = 0; j < 300; j++) engine.step(drone, 0.02)
  const state = engine.states.get(aircraft.id)
  near(state.plan.mass, 760 + 500 + 150 + 5)
  assert(
    state.spin > 0 &&
      state.yaw > 0 &&
      state.roll > 0 &&
      state.pitch > 0 &&
      state.pos.y > 0 &&
      state.sensor['LiDAR m'] > 0,
  )
  const noFly = example(4)
  noFly.objects.push(create('Restricted Zone', [100, 0, 0]))
  const blocked = new AviationEngine()
  blocked.step(noFly, 0.02)
  assert.equal([...blocked.states.values()][0].fault, 'Restricted')
  console.log('Aviation ms', Math.round(performance.now() - start))
} finally {
  await server.close()
}
