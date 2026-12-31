export default async function ({ assert, near, question, core, out }) {
  near(question({ priorityPct: 0 }).metrics[0][1], 0)
  near(question({ priorityPct: 100 }).metrics[1][1], 0)
  const quiet = question({ holdPct: 100, sunMax: 0, socStart: 10 })
  near(quiet.metrics[2][1], 10)
  const { run } = await core('lab/model'),
    { default: base } = await core('lab/cases/66')
  near(question({ holdPct: 0, priorityPct: 100 }).metrics[0][1], run(base, {}).metrics[0][1])
  for (const h of out.bus) {
    near(h.shed, h.gap + h.other)
    assert.ok(h.gap <= h.prior + 1e-7)
  }
}
