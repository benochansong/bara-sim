export default async function ({ assert, near, question, core, out }) {
  const a = out.summary.rows
  assert.equal(a.length, 3)
  near(a[1][5], a[0][6])
  near(a[2][5], a[1][6])
  near(
    a.reduce((s, r) => s + r[4], 0),
    out.metrics[1][1],
  )
  near(question({ saleCap: 0 }).summary.rows[0][2], 0)
  const { demoSeries } = await core('lab/sources'),
    { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/80')
  assert.equal(run(study, {}, { intervals: demoSeries.slice(0, 288) }).summary.rows.length, 1)
}
