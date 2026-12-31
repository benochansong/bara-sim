export default async function ({ assert, near, question, core, out }) {
  assert.equal(out.rows.length, 20)
  const { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/67')
  near(run(study, out.transfer.values).metrics[0][1], Math.max(...out.rows.map((r) => r[1])))
  near(question({ priorityPct: 0 }).metrics[2][1], 20)
  assert.throws(() => question({ blackoutH: 24 }))
  assert.equal(question({ blackoutH: 1 }).rows.length, 24)
}
