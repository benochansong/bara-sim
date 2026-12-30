import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
})
try {
  const load = (name) => server.ssrLoadModule('/src/modules/' + name + '.ts')
  const { exercise } = await load('electrical/examples'),
    { Automation } = await load('electrical/automation')
  const { Motion } = await load('mechanical/Motion'),
    { Factory } = await load('industrial/Factory'),
    { FluidEngine } = await load('fluid/engine')
  const { blank, schema } = await server.ssrLoadModule('/src/core/project/model.ts')
  const near = (a, b, t = 1e-6) => assert(Math.abs(a - b) <= t, a + ' ≠ ' + b)
  function rig(i) {
    const sample = exercise(i),
      project = schema.parse(JSON.parse(JSON.stringify({ ...blank(), ...sample })))
    const r = { motion: new Motion(), factory: new Factory(), fluid: new FluidEngine(), project }
    const a = new Automation()
    function step(n = 1) {
      for (let j = 0; j < n; j++) {
        const p = a.run(project, 1 / 60, r)
        r.motion.step(p.objects, 1 / 60)
        r.factory.step(p, 1 / 60, r.motion)
        r.fluid.step(p, 1 / 60, r.motion)
      }
    }
    return { a, r, project, step, id: sample.selected.id }
  }
  const { PLC } = await load('electrical/plc'),
    { control, rung } = await load('electrical/catalog'),
    { contact, circuit, component } = await load('electrical/circuit')
  const { synchronous, slip, kWh, waveform } = await load('electrical/calculations')
  near(synchronous(60, 4), 1800)
  near(slip(1800, 1740), 1 / 30)
  near(kWh(1000, 7200), 2)
  near(waveform('Sine', 220, 60, 0, 1 / 240), 220 * Math.SQRT2)
  assert.equal(contact(false, true), true)
  assert.equal(contact(true, false), true)
  const row = (op, dest, args, when = 'I0.0', block = false) =>
    rung.parse({ id: crypto.randomUUID(), op, dest, when, args, block })
  const plc = new PLC(),
    c = control.parse({
      program: [row('TON', 'T0', '0.1'), row('CTU', 'C0', '2'), row('OUT', 'Q0.0', '', 'I0.0 & !I0.1')],
    })
  for (let n = 1; n <= 5; n++) {
    const m = plc.scan(c, { 'I0.0': 1 })
    assert.equal(m.T0, +(n === 5))
    assert.equal(m.C0, 0)
    assert.equal(m['Q0.0'], 1)
  }
  plc.scan(c, { 'I0.0': 0 })
  assert.equal(plc.scan(c, { 'I0.0': 1 }).C0, 1)
  const blocks = control.parse({
    program: [row('ADD', 'D1', 'D0 4', '', true), row('MULTIPLY', 'D0', '2 3', '', true)],
  })
  near(new PLC().scan(blocks, {}).D1, 10)
  blocks.program[1].args = 'D1 3'
  assert.throws(() => new PLC().scan(blocks, {}), /cycle/)
  assert.throws(
    () =>
      new PLC().scan(
        control.parse({
          interlock: 'Q0.0 Q0.1',
          program: [row('OUT', 'Q0.0', ''), row('OUT', 'Q0.1', '')],
        }),
        { 'I0.0': 1 },
      ),
    /Interlock/,
  )
  const missing = exercise(0)
  missing.control.wires = missing.control.wires.filter((w) => !w.b.includes(missing.objects[1].id))
  assert.throws(() => circuit(missing.objects.filter(component), missing.control), /ground/)
  const latch = rig(4)
  function toggle(name, v) {
    latch.project.objects = latch.project.objects.map((o) =>
      o.name === name ? { ...o, electric: { ...o.electric, switch: v } } : o,
    )
    latch.step(6)
  }
  toggle('Start', true)
  toggle('Start', false)
  assert.equal(latch.a.coils.size, 1)
  toggle('Stop', true)
  assert.equal(latch.a.coils.size, 0)
  const safety = rig(5)
  safety.step(60)
  safety.project.control.emergency = true
  safety.step(2)
  safety.project.control.emergency = false
  safety.step(30)
  near(safety.r.motion.state.get(safety.id).rpm, 0)
  assert(safety.a.stopLatch)
  safety.a.reset()
  safety.project.control.inputs = { 'I0.1': 1, 'I0.0': 0 }
  safety.step(30)
  assert(safety.r.motion.state.get(safety.id).rpm < 0)
  const over = rig(0),
    { device } = await load('electrical/examples')
  const fuse = device('Fuse', 350, 100, { trip: 1 })
  over.project.objects.push(fuse)
  const wire = over.project.control.wires.find((w) => w.b.endsWith(over.id + ':0'))
  const prev = wire.b
  wire.b = fuse.id + ':0'
  over.project.control.wires.push({ id: crypto.randomUUID(), a: fuse.id + ':1', b: prev })
  over.step(4)
  assert(over.a.stopLatch && over.a.trips.has(fuse.id))
  near(over.a.result.current, 0)
  const short = rig(0)
  short.project.control.wires.push({ id: crypto.randomUUID(), a: short.id + ':0', b: short.id + ':1' })
  short.step()
  assert.match(short.a.error, /Short/)
  const timed = rig(6)
  timed.step(50)
  near(timed.r.motion.state.get(timed.id).rpm, 0)
  timed.step(130)
  assert(timed.r.motion.state.get(timed.id).rpm > 0)
  const start = performance.now()
  for (let i = 0; i < 24; i++) {
    const { a, r, step, id } = rig(i)
    step([7, 18, 23].includes(i) ? 1100 : 180)
    console.log(
      i,
      a.error,
      r.fluid.error,
      a.result?.current,
      a.plc.memory['Q0.0'],
      r.factory.output,
      r.factory.rejected,
      r.motion.state.get(id)?.rpm,
    )
    if (a.error || r.fluid.error) process.exitCode = 1
    if (i === 6) assert.equal(a.plc.memory.T0, 1)
    if (i === 10) near(r.motion.state.get(id).rpm, 1740)
    if (i === 9) assert(Math.abs(900 - r.motion.state.get(id).rpm) < 100)
    if (i === 18 || i === 23) {
      assert.equal(a.plc.memory.C0, 1)
      assert.equal(a.plc.memory['Q0.0'], 0)
      assert(r.factory.output > 0)
      assert([...r.factory.machines.values()].some((s) => s.count > 0))
      assert([...r.fluid.state.stroke.values()].length)
      const bin = r.project.objects.find((o) => o.name === 'Metal bin')
      assert(r.factory.machines.get(bin.id).count > 0)
    }
    if (i === 11) assert(a.plc.memory.AI0 > 0)
    if (i === 20 || i === 21) assert(a.plc.memory.AI0 > 0)
    if (i === 0) {
      near(a.result.current, 2)
      near(a.result.total, 24)
    }
    if (i === 1) near(a.result.equivalent, 30)
    if (i === 2) near(a.result.equivalent, 5)
  }
  console.log(performance.now() - start)
} finally {
  await server.close()
}
