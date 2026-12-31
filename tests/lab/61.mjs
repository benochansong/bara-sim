export default async function ({ assert, near, question, core, out }) {
  const { run } = await core('lab/model'),
    { default: water } = await core('lab/cases/55')
  near(
    out.rows.reduce((s, r) => s + r[3], 0),
    run(water, {}).metrics[1][1],
  )
  near(out.metrics[0][1] - question({ siteBase: 0, shiftKW: 0 }).metrics[0][1], 366)
  for (const [, d, h, w, o] of out.rows) near(d, h + w + o)
  assert.throws(() => question({ rise: 70 }))
}
