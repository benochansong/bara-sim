export default async function ({ assert, near, question, core, out }) {
  assert.deepEqual(
    out.summary.rows.map((r) => r[0]),
    [5, 2.5, 1],
  )
  const { prepared } = await core('lab/cases/84'),
    { inputsFor } = await core('lab/model'),
    { default: study } = await core('lab/cases/96')
  const x = prepared(inputsFor(study, {}), {}, 5)
  near(x.length, 4320)
  assert.equal(x.filter((h) => h.offline).length, 300)
  for (const [i, r] of out.rows.entries()) {
    near(r[0], x[i * 5 + 4].end)
    near(r[2], x[i * 5 + 4].b.e)
  }
  near(question({ packKWh: 0 }).metrics[0][1], 0)
}
