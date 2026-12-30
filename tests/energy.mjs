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

  const { example, unit } = await load('energy/design'),
    { EnergyEngine, batch } = await load('energy/engine'),
    { watts, windW, hydroKW, lossW, sun, pv, branch, turbine, storage, dispatch } =
      await load('energy/models'),
    { financial, price, irr, npv } = await load('energy/finance')
  const p = example(2),
    u = p.objects[1].power,
    f = p.grid.finance
  near(watts(1000, 2, 0.2), 400)
  near(pv(u, sun(p.grid, 0)).rated, 100)
  near(100 * 4, 400)
  near(1 * 0.15 * 8760, 1314)
  near(windW(1.225, 100, 10), 61250)
  near(hydroKW(1, 10, 0.8), 78.48)
  near(lossW(100, 0.1), 1000)
  near(price(f) * 1e5, 15e6)
  near(financial({ ...f, pv: 0, maintenance: 1e7, years: 1 }, 1e5, 0, 0, 0).LCOE, 100)
  assert.equal(financial(f, 0, 0, 0, 0).LCOE, undefined)
  near(npv([-100, 110], 0.1), 0)
  near(irr([-100, 110]), 0.1)
  assert.equal(irr([-100, 110, -50]), undefined)
  assert(sun(p.grid, 0).alt > 1)
  near(pv(u, sun(p.grid, 12)).net, 0)
  near(pv(u, sun(p.grid, 0), 1).net, 0)
  assert(pv({ ...u, tilt: 90 }, sun(p.grid, 0)).net < pv(u, sun(p.grid, 0)).net)
  near(turbine(u, 1.225, 26), 0)
  near(turbine(u, 1.225, 1), 0)
  assert(turbine(u, 1.225, 15) <= u.ratedKW)
  near(branch({ ...u, primaryV: 1000, turns: 5 }, 30).secondary, 200)
  const a = unit('ESS Container', [0, 0, 0], '', {
      chargeKW: 100,
      dischargeKW: 100,
      chargeEff: 0.9,
      dischargeEff: 0.9,
      pcsIn: 1,
      pcsOut: 1,
      soc: 0,
      fadeCycle: 0,
      fadeYear: 0,
      reserve: 0,
    }).power,
    b = storage(a)
  dispatch(a, b, 100, 1)
  near(b.energy, 90)
  near(dispatch(a, b, -100, 1).discharge, 81)
  near(b.energy, 0)
  const start = performance.now()
  for (let j = 0; j < 20; j++) {
    const q = schema.parse(JSON.parse(JSON.stringify(example(j)))),
      e = new EnergyEngine()
    for (let i = 0; i < 96; i++) {
      e.solve(q, 0.25, { Building: 100, Factory: 25, EV: 80, Aviation: 250 })
      const m = e.summary
      assert(Object.values(m).every(Number.isFinite))
      near(m['Residual kW'], 0)
      assert(m['Self-use %'] <= 100.00001 && m['Self-supply %'] <= 100.00001)
      for (const x of e.stores.values()) assert(x.energy >= 0 && x.energy <= x.cap * x.health)
      for (const v of e.values.values()) assert(!(v.charge && v.discharge))
    }
    console.log(j, Math.round(e.generation), Math.round(e.unmet), [...e.warnings])
    if (j === 18) {
      near(e.summary['EV kW'], 80)
      near(e.summary['UAM kW'], 250)
    }
  }
  const q = example(10)
  q.grid.hour = 0
  q.grid.policy = 'Cost'
  const e = new EnergyEngine()
  e.solve(q, 1)
  assert(e.summary['Charge kW'] > 0)
  q.grid.policy = 'Islanded'
  q.grid.weather.dni = 0
  e.solve(q, 24)
  near(e.green, 0)
  assert(e.unmet > 0 && e.warnings.has('Unserved demand'))
  const city = example(18),
    m = new EnergyEngine()
  city.objects.push(unit('EV Charging Station', [0, 0, 0], city.objects[0].id, { source: 'EV' }))
  m.solve(city, 1, { EV: 90, Aviation: 250, Building: 100 })
  assert(m.warnings.has('Duplicate meter · EV'))
  const { TransportEngine } = await load('transportation/engine'),
    { AviationEngine } = await load('aviation/engine'),
    { BuildingEngine } = await load('building/engine'),
    { Factory } = await server.ssrLoadModule('/src/modules/industrial/Factory.ts')
  for (const no of [12, 18, 19]) {
    const model = example(no),
      engine = new EnergyEngine(),
      rt = {
        transport: new TransportEngine(),
        aviation: new AviationEngine(),
        building: new BuildingEngine(),
        factory: new Factory(),
      }
    const dt = 0.02
    if (no === 19) {
      model.grid.policy = 'Islanded'
      model.grid.weather.dni = 0
      model.grid.weather.windMS = 0
      model.objects.find((x) => x.power?.role === 'Battery').power.soc = 0
    }
    for (let i = 0; i < 250; i++) {
      rt.factory.step(model, dt, { state: new Map() })
      rt.building.step(model, dt)
      rt.transport.step(model, dt)
      rt.aviation.step(model, dt, rt)
      engine.step(model, dt, rt)
      near(engine.summary['Residual kW'], 0)
    }
    if (no === 12) assert(engine.inputs.Factory > 0)
    if (no === 18) {
      assert(engine.inputs.EV > 0 && engine.inputs.Aviation > 0 && engine.inputs.Building > 0)
      near(engine.supply.EV, rt.transport.grid)
      near(engine.supply.Aviation, rt.aviation.grid + rt.aviation.terminal)
    }
    if (no === 19) {
      assert(engine.unmet > 0)
      near(rt.transport.grid, 0)
      for (const v of rt.transport.states.values()) near(v.charged, 0)
      assert([...rt.aviation.states.values()][0].fault)
    }
  }
  const dc = example(12),
    line = dc.objects.find((o) => o.power?.role === 'Tie'),
    test = new EnergyEngine()
  test.solve(dc, 1, { Factory: 20 })
  near(test.values.get(line.id)['Transfer kW'], test.summary['Served kW'] + test.summary['Line loss kW'])
  line.power.enabled = false
  test.solve(dc, 1, { Factory: 20 })
  assert(test.unmet > 0)
  const annual = batch(p, {}, 8760)
  near(
    annual.months.reduce((s, x) => s + x),
    annual.summary['Generated kWh'],
    1e-5,
  )
  console.log('Energy 20 scenarios + 8760 hours ms', Math.round(performance.now() - start))
} finally {
  await server.close()
}
