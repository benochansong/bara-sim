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

  const { FluidEngine } = await load('fluid/engine'),
    { Motion } = await load('mechanical/Motion')
  const { BuildingEngine, dimensions, network } = await load('building/engine'),
    { component, preset, duplicate } = await load('building/design'),
    { weatherCSV } = await load('building/import'),
    { Automation } = await load('electrical/automation'),
    { Factory } = await load('industrial/Factory')
  const {
    heat,
    waterHeat,
    ratio,
    ach,
    tower,
    cycle,
    energy,
    duct,
    exchanger,
    humidity,
    enthalpy,
    mix,
    psychro,
    uValue,
  } = await load('building/calculations')
  near(heat(0.5, 100, 20), 1000)
  near(waterHeat(1, 5), 20900)
  near(ratio(100, 25), 4)
  near(ratio(80, 100), 0.8)
  near(ach(600 / 3600, 300), 2)
  near(ratio(1500, 1000), 1.5)
  assert.equal(ratio(1, 0), undefined)
  near(energy(10, 24), 240)
  near(tower(35, 30, 25).range, 5)
  near(tower(35, 30, 25).approach, 5)
  const a = component('Office'),
    w = component('Exterior Wall'),
    d = component('Rectangular Duct')
  near(dimensions(a).area, 48)
  near(dimensions(a).volume, 144)
  near(uValue(w.building.layers), 1 / (0.17 + 0.15 / 1.7 + 0.08 / 0.04))
  near(duct(1, 0.5, 0.5, 2).speed, 4)
  d.building.from = a.id
  const d2 = structuredClone(d)
  d2.id = 'B'
  const n = network([d, d2], a.id, 2)
  near(
    [...n.data.values()].reduce((s, v) => s + v['Air m³/s'], 0),
    2,
  )
  const x = exchanger(55, 10, 1, 2, 1200)
  near(4180 * (55 - x.hot), 8360 * (x.cold - 10))
  near(x.lmtd * 1200, x.q)
  const y = cycle(0.5, 400, 450, 200)
  near(y.reject, y.cooling + y.power)
  near(y.COP, 4)
  const z = psychro(25, 50, 101.325)
  near(z.dew, 13.86, 0.03)
  near(z.w, 0.00988, 0.00002)
  const v = humidity(10, 40, 101.325),
    m = mix(25, z.w, 10, v, 0.4)
  near(enthalpy(m.t, m.w), z.h * 0.6 + 0.4 * enthalpy(10, v))
  assert.throws(() => ach(1, -1))
  assert.throws(() => cycle(1, 400, 300, 100))
  assert.throws(() => psychro(25, 110, 100))
  assert.throws(() => weatherCSV('hour,F,RH,W/m2\n0,50,20,10'))
  const invalid = preset(0)
  invalid.objects[0].building.layers[0].k = -1
  assert(!schema.safeParse(invalid).success)
  const csv = weatherCSV('hour,C,RH,W/m2\n0,10,50,100')
  assert.equal(csv[0][1], 10)
  for (let i = 0; i < 14; i++) {
    const p = schema.parse(JSON.parse(JSON.stringify(preset(i)))),
      b = new BuildingEngine(),
      r = {
        fluid: new FluidEngine(),
        motion: new Motion(),
        building: b,
        electrical: new Automation(),
        factory: new Factory(),
        project: p,
      }
    r.fluid.step(p, 1 / 60, r.motion)
    assert(!r.fluid.error, r.fluid.error)
    for (let j = 0; j < 120; j++) b.step(r.electrical.run(p, 1 / 60, r), 1 / 60, r)
    assert(!b.error, b.error)
    assert(!r.electrical.error, r.electrical.error)
    const sample = b.sample(p.objects[0].id)
    assert(Object.values(sample).every(Number.isFinite))
    assert(sample['Indoor °C'] !== p.objects[0].building.initial)
    if (i === 9 || i === 10) {
      assert(sample.PUE > 1)
      near(sample.PUE, b.total / b.it)
    } else assert(!('PUE' in sample))
    if (i === 8) assert(sample['Water L'] > 0)
    if (i === 5) assert(sample['Heating kW'] > 0)
    if (i === 11) assert(r.electrical.plc.memory['AI0'] > 0)
    if (i === 1) assert(sample['Fan kW'] > 0)
  }
  const run = (dt) => {
    const p = preset(1),
      b = new BuildingEngine()
    for (let i = 0; i < 600 / dt; i++) b.solve(p, dt)
    return b.states.get(p.objects[0].id).temp
  }
  near(run(1), run(5), 0.05)
  const p = preset(10)
  const copy = duplicate(p.objects, 1, 3.5)
  assert.equal(copy[1].building.zone, copy[0].id)
  p.objects.push(...copy)
  const start = performance.now(),
    b = new BuildingEngine()
  for (let i = 0; i < 720; i++) b.solve(p, 5)
  console.log(
    'Building PASS',
    p.objects.length,
    'objects, 720 steps ms',
    Math.round(performance.now() - start),
  )
  assert(schema.parse({ ...blank() }).climate)
} finally {
  await server.close()
}
