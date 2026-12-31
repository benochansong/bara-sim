export default async function ({ assert, near, question, core, out }) {
  const { default: base } = await core('lab/cases/83'),
    { run } = await core('lab/model')
  assert.deepEqual(question({ leadMin: 0 }).metrics, run(base, {}).metrics)
  near(out.rows.filter((r) => r.at(-2)).length, 24)
  near(question({ eventStart: 30 }).rows.filter((r) => r.at(-2)).length, 6)
  near(question({ eventLength: 0 }).rows.filter((r) => r.at(-2)).length, 0)
  assert.throws(() => question({ leadMin: 89 }))
  for (const r of out.rows) assert.ok(r[1] <= 45 + 1e-7)
}
