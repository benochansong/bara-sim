export default async function ({ assert, near, question, core, out }) {
  const { saveBundle, readBundle } = await core('lab/bundle'),
    { default: study } = await core('lab/cases/99'),
    { demoSeries, example } = await core('lab/sources'),
    { run } = await core('lab/model')
  const record = { intervals: demoSeries, curve: example }
  const file = JSON.parse(saveBundle(study, { baseScale: 80 }, record, out))
  file.outcome.rows[0][1] = -300
  const { inputs, data } = readBundle(study, JSON.stringify(file))
  assert.deepEqual(data, record)
  const result = run(study, inputs, data)
  near(result.rows[0][1], demoSeries[0][1])
  near(result.rows[0][2], demoSeries[0][1] * 0.8)
  near(
    result.summary.rows.reduce((s, r) => s + r[5], 0),
    300,
  )
  for (const mutate of [
    (a) => a.version++,
    (a) => (a.inputs.eventStart = 4),
    (a) => (a.units.baseScale = 'kW'),
    (a) => a.curve.pop() && a.curve.reverse(),
    (a) => (a.series[0][0] = 0),
    (a) => delete a.inputs.baseScale,
    (a) => (a.inputs.surprise = 1),
    (a) => a.series.pop(),
  ]) {
    const bad = structuredClone(file)
    mutate(bad)
    assert.throws(() => readBundle(study, JSON.stringify(bad)))
  }
  const demo = JSON.parse(saveBundle(study, {}, {}, out))
  demo.series[0][1]++
  assert.throws(() => readBundle(study, JSON.stringify(demo)))
}
