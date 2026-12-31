export default async function ({ assert, near, question, core, out }) {
  const { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/74'),
    { default: model } = await core('lab/cases/71')
  const meter = run(model, {}).rows.map(([t, d, , , pv]) => [t, d, pv])
  const a = run(study, {}, { meter })
  for (const [, e, u, g, v, k, m, b, f] of a.rows) {
    near(e, u)
    near(g, v)
    near(k, m)
    near(b, f)
  }
  near(a.metrics[2][1], 0)
  for (const h of out.bus) near(h.residual, 0)
  assert.throws(() => question({ blackoutAt: 23 }))
}
