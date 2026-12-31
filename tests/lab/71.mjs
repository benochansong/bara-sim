export default async function ({ assert, near, question, core, out }) {
  const { meterHeader, readMeter, demoMeter } = await core('lab/sources'),
    file = meterHeader + '\n' + demoMeter.join('\n')
  assert.deepEqual(readMeter(file), demoMeter)
  for (const s of [
    file.replace('kW', 'W'),
    file.replace('2,12.6', '1,12.6'),
    file.replace('12.6', '-1'),
    file.slice(0, file.lastIndexOf('\n')),
    file + '\n25,1,2',
  ])
    assert.throws(() => readMeter(s))
  const { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/71')
  const perfect = run(study, {}, { meter: out.rows.map((r) => [r[0], r[1], r[4]]) })
  for (const m of perfect.metrics) near(m[1], 0)
  near(out.metrics[1][1] - question({ siteBase: 8 }).metrics[1][1], 24)
}
