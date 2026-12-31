export default async function ({ assert, near, question, core, out }) {
  const { saveBundle, readBundle } = await core('lab/bundle'),
    { default: study } = await core('lab/cases/100'),
    { default: other } = await core('lab/cases/99'),
    { run } = await core('lab/model')
  const { html } = await core('lab/publication')
  const archive = saveBundle(study, {}, {}, out)
  const { inputs, data } = readBundle(other, archive)
  assert.deepEqual(run(study, inputs, data).rows, out.rows)
  assert.equal(out.rows.length, 864)
  near(
    out.tables[1].rows.reduce((a, r) => a + r[6], 0),
    out.metrics[3][1],
  )
  for (const [i, c] of out.checks.entries()) near(c.actual, out.tables[0].rows[[0, 1, 2, 4][i]][3])
  for (const row of out.tables[4].rows) near(row[2], 0, 1e-8)
  assert.equal(
    question({ load: 0, extra: 0, waterUse: 0, lateUse: 0, baseScale: 0 }).tables[2].rows.length,
    0,
  )
  const { demoSeries } = await core('lab/sources')
  const intervals = Array.from({ length: 2016 }, (_, i) => [
    (i + 1) * 5,
    ...demoSeries[i % 864].slice(1),
  ])
  const week = run(study, {}, { intervals })
  assert.equal(week.tables[1].rows.length, 7)
  assert.ok(saveBundle(study, {}, { intervals }, week).length < 4000000)
  for (const ko of [true, false]) {
    const doc = html(study, {}, out, {}, ko, '<script>bad</script>')
    assert.ok(!doc.includes('<script>') && doc.includes('&lt;script&gt;'))
    assert.ok(doc.includes(ko ? '통합 설비 보고서' : 'Facility report'))
  }
}
