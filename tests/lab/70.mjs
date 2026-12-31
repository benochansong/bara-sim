export default async function ({ assert, near, question, core, out }) {
  const { default: study } = await core('lab/cases/68'),
    { run } = await core('lab/model')
  assert.equal(out.rows.length, 154)
  for (const [, gap, cap, hold, start, ok] of out.rows.filter((_, i) => i % 30 === 0)) {
    const r = run(study, { packKWh: cap, holdPct: hold })
    near(gap, r.metrics[1][1])
    near(start, r.metrics[0][1])
    near(ok, +(gap <= 1e-8))
  }
  near(out.transfer.values.packKWh, Math.min(...out.rows.filter((r) => r[5]).map((r) => r[2])))
  assert.equal(question({ sunMax: 0, packKW: 0 }).transfer, undefined)
}
