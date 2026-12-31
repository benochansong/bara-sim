export default async function ({ assert, near, question, core, out }) {
  const { readSeries, seriesHeader, demoSeries, sources } = await core('lab/sources'),
    { default: study } = await core('lab/cases/76'),
    { run } = await core('lab/model')
  const raw = seriesHeader + '\r\n' + demoSeries.join('\r\n')
  assert.deepEqual(readSeries(raw), demoSeries)
  for (const x of [
    raw.replace('5,', '10,'),
    raw.replace('base_kW', 'W'),
    raw + '\n5000,1,1',
    raw.replace('5,20', '5,-20'),
  ])
    assert.throws(() => readSeries(x))
  const intervals = Array.from({ length: 2016 }, (_, i) => [(i + 1) * 5, 4, 2])
  near(run(study, {}, sources.parse({ intervals })).metrics[1][1], 672)
  near(out.metrics[0][1], 3)
  near(question({ sunScale: 0 }).metrics[2][1], 0)
}
