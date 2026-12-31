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
  {
    const { readCSV, analyze } = await core('dynamics/signals')
    const tone = Array.from({ length: 256 }, (_, i) => 2 + 3 * Math.sin((2 * Math.PI * i) / 16))
    const record = readCSV('t_s,a_m_s2\n' + tone.map((x, i) => [i / 256, x].join(',')).join('\n'))
    const opt = { ...single.signal, window: 'Rectangular' }
    for (const window of ['Rectangular', 'Hann', 'Hamming', 'Blackman']) {
      const s = analyze(record, { ...opt, window })
      near(s.peaks[0].hz, 16)
      near(s.peaks[0].amp, 3, 0.001)
      near(s.rms, 3 / Math.sqrt(2))
      near(s.integral, s.weighted, 1e-9)
    }
    const alt = analyze(
      { ...record, samples: tone.map((_, i) => 2 + (-1) ** i) },
      { ...opt, center: false },
    )
    near(alt.rows.at(-1).amp, 1)
    near(alt.rows[0].amp, 2)
    near(alt.integral, 5)
    const recovered = readCSV(traceCSV(r))
    assert.deepEqual(recovered.samples, r.a)
    for (const bad of [
      '',
      't_s,a_m_s2\n0,1',
      't_s,a_m_s2\n' + tone.map((x, i) => [i === 4 ? 0 : i, x].join(',')).join('\n'),
      traceCSV(r).replace('0,0,', '0,,').replace('a_m_s2', 'missing'),
    ])
      assert.throws(() => readCSV(bad))

    console.log('STEP 22 PASS')
  }
  {
    const { rainflow, damage } = await core('dynamics/fatigue')
    const bins = rainflow([-2, 1, -3, 5, -1, 3, -4, 4, -2, 6])
    assert.deepEqual(
      bins.map((b) => [b.count, b.range, b.mean]),
      [
        [0.5, 3, -0.5],
        [0.5, 4, -1],
        [1, 4, 1],
        [0.5, 8, 1],
        [1, 6, 1],
        [0.5, 9, 0.5],
        [0.5, 10, 1],
      ],
    )
    assert.deepEqual(rainflow([1, 1, 1]), [])
    assert.equal(rainflow([0, 1, 1, 3, 4])[0].count, 0.5)
    const opts = { ...single.fatigue, area: 1, blocks: 1, reference: 100, ultimate: 400 }
    const base = damage([-100, 100, -100], opts)
    near(base.total, 1e-6, 1e-12)
    near(
      damage([-100, 100, -100], { ...opts, preload: 100, blocks: 10 }).total,
      1e-5 * (4 / 3) ** 4,
      1e-12,
    )
    near(damage([-100, 100, -100], { ...opts, preload: -20 }).total, 1e-6, 1e-12)
    assert.throws(() => damage([0, 400, 0], opts), /LIMIT/)

    console.log('STEP 23 PASS')
  }
  {
    const { explore, dominates, candidate } = await core('dynamics/design')
    const { sweep } = await core('dynamics/harmonic')
    const c = example(2)
    const results = explore(c)
    assert.equal(results.length, 25)
    const mid = results[12]
    near(mid.nominal, sweep(c, modes(c)).best.x * 1000, 1e-10)
    assert.deepEqual(candidate(c, mid).stages, c.stages)
    assert.ok(results.every((p) => p.peak >= p.nominal))
    assert.ok(results.some((p) => p.front))
    for (const p of results.filter((a) => a.front))
      assert.ok(!results.some((q) => q.ok && dominates(q, p)))
    assert.ok(dominates({ mass: 1, peak: 1 }, { mass: 2, peak: 1 }))
    assert.ok(!dominates({ mass: 1, peak: 2 }, { mass: 2, peak: 1 }))
    assert.equal(
      explore({ ...c, design: { ...c.design, limit: 0.001, steps: 3 } }).filter((p) => p.ok).length,
      0,
    )
    assert.throws(() => explore({ ...c, design: { ...c.design, m1: 0.1 } }))

    console.log('STEP 24 PASS')
  }
  {
    const { compare, align, reference, comparisonCSV } = await core('dynamics/validation')
    const { experiment } = await core('dynamics/model')
    const { htmlReport } = await server.ssrLoadModule('/src/workspaces/dynamics/report.ts')
    const model = dynamics.parse({ ...single, validation: { baseline: experiment.parse(single) } })
    const record = reference(model)
    const same = compare(r, record, 0)
    near(same.rmse, 0)
    near(same.correlation, 1)
    const shifted = compare(r, { ...record, samples: record.samples.map((v) => v + 2) }, 0)
    near(shifted.bias, -2)
    near(shifted.rmse, 2)
    const line = {
      ...r,
      time: Array.from({ length: 101 }, (_, i) => i / 100),
      a: Array.from({ length: 101 }, (_, i) => i / 10),
    }
    const linear = { rate: 50, start: 132, samples: Array.from({ length: 51 }, (_, i) => i / 5) }
    near(compare(line, linear, 0).rmse, 0)
    const flat = { ...linear, samples: linear.samples.map(() => 0) }
    assert.equal(compare(line, flat, 0).correlation, null)
    assert.equal(compare(line, flat, 0).normalized, null)
    assert.throws(() => align(line, flat, 0))
    assert.throws(() => compare(line, linear, 990))
    const delayed = { ...record, samples: [...Array(12).fill(0), ...record.samples.slice(0, -12)] }
    near(align(r, delayed, 0), 12000 / single.rate)
    near(compare(r, delayed, 12000 / single.rate).rmse, 0)
    assert.equal(comparisonCSV(same).split('\n').length, r.time.length + 1)
    const title = '<script>bad()</script>'
    const report = htmlReport(title, model, same, record, (a) => a)
    assert.ok(report.includes('&lt;script&gt;') && !report.includes('<script>'))
    assert.deepEqual(
      schema.parse(JSON.parse(JSON.stringify({ ...blank(), dynamics: model }))).dynamics,
      model,
    )

    console.log('STEP 25 PASS')
  }
  {
    const { table, convert, exportSI, readCSV } = await core('dynamics/instrument')
    const raw = [
      'Time;"A;X";Y',
      ...Array.from({ length: 64 }, (_, i) => [100 + i * 2, -5, i + 2].join(';')),
    ].join('\r\n')
    const m = { file: 'rig.csv', time: 'Time', axis: 'Y', clock: 'ms', unit: 'mg', scale: 2, zero: 2 }
    const data = table(raw),
      sig = convert(data, m)
    near(sig.rate, 500)
    near(sig.start, 0.1)
    near(sig.samples[1], 0.0196133)
    near(convert(data, { ...m, unit: 'g' }).samples[1], 19.6133)
    near(convert(data, { ...m, unit: 'mm/s²' }).samples[1], 0.002)
    assert.deepEqual(readCSV(exportSI(sig)).samples, sig.samples)
    assert.deepEqual(dynamics.parse({ signal: { record: sig } }).signal.record.instrument, m)
    assert.throws(() => table(raw.replace('"A;X"', 'Time')))
    for (const bad of [{ clock: 'min' }, { unit: 'kg' }, { axis: 'Time' }, { scale: 0 }])
      assert.throws(() => convert(data, { ...m, ...bad }))
    assert.throws(() => convert(table(raw.replace('102;', '103;')), m))
    assert.throws(() => convert(table(raw.replace('102;-5;3', '102;-5;')), m))
    console.log('STEP 26 PASS')
  }
  {
    const { resample, recording } = await core('dynamics/resample')
    const { reference } = await core('dynamics/validation')
    const raw = {
      start: 1.25,
      rate: 1024,
      samples: Array.from(
        { length: 4097 },
        (_, i) => 2 + Math.cos((i * Math.PI) / 16) + Math.sin((2 * Math.PI * 224 * i) / 1024),
      ),
    }
    const band = { rate: 256, cutoff: 96 }
    const out = resample(raw, band)
    assert.equal(out.start, raw.start)
    assert.equal(out.samples.length, 1025)
    const err = Math.max(
      ...out.samples.slice(30, -30).map((v, i) => Math.abs(v - 2 - Math.cos(((i + 30) * Math.PI) / 4))),
    )
    assert.ok(err < 0.001)
    console.log('32 Hz + 224 Hz max interior error', err)
    const odd = resample({ ...raw, samples: raw.samples.map(() => 3) }, { rate: 411.2, cutoff: 150 })
    assert.ok(odd.samples.every((x) => Math.abs(x - 3) < 1e-12))
    assert.ok((odd.samples.length - 1) / odd.rate <= 4)
    const data = dynamics.parse({
      signal: { record: raw, processing: band },
      validation: { useCsv: true },
    })
    assert.deepEqual(recording(data.signal), out)
    assert.deepEqual(reference(data), out)
    assert.throws(() => resample(raw, { ...band, cutoff: 130 }))
    assert.throws(() => resample(raw, { ...band, rate: 0 }))
    assert.throws(() => dynamics.parse({ signal: { processing: band } }))
    console.log('STEP 27 PASS')
  }
  {
    const { estimate } = await core('dynamics/decay')
    const c = example(1),
      s = { start: 0, rate: 512, samples: transient(c).a }
    const test = estimate(s, c.decay)
    assert.equal(test.accepted, true)
    near(test.zeta, c.damping, 0.0001)
    near(test.natural, modes(c)[0].hz, 0.003)
    const synth = (z) => ({
      ...s,
      samples: Array.from(
        { length: 1024 },
        (_, i) =>
          4.8 +
          2 *
            Math.exp((-z * 2 * Math.PI * 11 * i) / 512) *
            Math.cos((2 * Math.PI * 11 * Math.sqrt(1 - z * z) * i) / 512 + 0.2),
      ),
    })
    const known = estimate(synth(0.035), c.decay)
    console.log('Synthetic decay', known.zeta, known.natural, known.r2)
    assert.equal(known.accepted, true)
    near(known.zeta, 0.035, 0.00002)
    near(known.natural, 11, 0.001)
    for (const z of [0, -0.02]) assert.equal(estimate(synth(z), c.decay).accepted, false)
    assert.throws(() => estimate({ ...s, samples: Array(200).fill(1) }, c.decay))
    assert.throws(() => estimate(s, { ...c.decay, end: 0.05 }))
    assert.throws(() => estimate(s, { ...c.decay, start: 1, end: 0.5 }))

    console.log('STEP 28 PASS')
  }
  {
    const { calibrate, updated } = await core('dynamics/calibration')
    const base = example(1)
    const target = updated(base, 1.2, 0.05)
    const record = { rate: base.rate, start: 0, samples: transient(target).a }
    const c = dynamics.parse({ ...base, signal: { record }, validation: { useCsv: true } })
    const result = calibrate(c)
    console.log('Calibration', result.best, result.before, result.after)
    assert.ok(result.improved)
    near(result.best.ratio, 1.2)
    near(result.best.zeta, 0.05)
    near(result.after.train, 0)
    near(result.after.test, 0)
    const changed = structuredClone(c)
    for (let i = result.split; i < record.samples.length; i++)
      changed.signal.record.samples[i] = result.baseline[i]
    const independent = calibrate(changed)
    assert.deepEqual(independent.best, result.best)
    assert.ok(!independent.improved)
    assert.ok(!calibrate({ ...c, ...{ stages: target.stages, damping: 0.05 } }).improved)
    assert.throws(() => calibrate({ ...c, calibration: { ...c.calibration, lo: 2 } }), /BOUNDS/)
    assert.throws(() => calibrate({ ...c, validation: { ...c.validation, lag: 5000 } }))
    assert.throws(
      () =>
        calibrate({ ...c, signal: { ...c.signal, record: { ...record, samples: Array(512).fill(0) } } }),
      /FLAT/,
    )

    console.log('STEP 29 PASS')
  }
  {
    const { pose, modePose, motionCSV } = await core('dynamics/replay')
    for (const n of [1, 2, 3]) {
      const c = example(n),
        out = transient(c)
      for (let j = 0; j < n; j++) {
        const measured = transient({ ...c, sensor: j })
        assert.deepEqual(measured.x, out.tracks[j].x)
        assert.deepEqual(measured.v, out.tracks[j].v)
        for (const i of [0, 1, 111, out.time.length - 1]) {
          const p = pose(out, out.time[i])[j]
          near(p.x, measured.x[i], 1e-12)
          near(p.v, measured.v[i], 1e-9)
        }
      }
      for (const m of out.modal) {
        const initial = modePose(m, 0),
          reverse = modePose(m, 0.5 / m.hz)
        near(Math.max(...initial.map(Math.abs)), 1)
        initial.forEach((v, i) => near(v, -reverse[i]))
      }
      const csv = motionCSV(out).split('\n')
      assert.equal(csv.length, out.time.length + 1)
      assert.equal(csv[0].split(',').length, 1 + n * 2)
    }
    const t = 0.01
    near(pose(r, t)[0].x, 0.002 * Math.cos(t * omega), 1e-7)
    assert.throws(() => pose(r, -1))
    console.log('STEP 30 PASS')
  }
} finally {
  await server.close()
}
