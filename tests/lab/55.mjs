export default async function ({ assert, near, question, core, out }) {
  near(out.metrics[0][1], 14 * (16 + 8 * 0.6) * 3.6)
  assert.equal(question({ quiet: 0 }).rows.filter((r) => r[1] === 0).length, 8)
  assert.throws(() => question({ flowSet: 500 }))
  const { matchSpeed } = await core('lab/cases/54'),
    { example } = await core('lab/sources'),
    { default: study } = await core('lab/cases/55'),
    { inputsFor } = await core('lab/model')
  const p = inputsFor(study, {})
  for (const [, kw, q, n, s, count] of out.rows) {
    assert.ok(n > 0 && count > 0)
    near(s, matchSpeed(p, example, q, n).d.s * 100)
    for (let i = 1; i <= 3; i++) assert.ok(kw <= (matchSpeed(p, example, q, i)?.d.kw ?? Infinity))
  }
}
