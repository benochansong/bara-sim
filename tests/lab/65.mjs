export default async function ({ assert, near, question, core, out }) {
  const no = question({ packKWh: 0 })
  near(no.metrics[0][1], no.metrics[1][1])
  for (const h of out.bus) {
    near(h.residual, 0)
    if (h.discharge) assert.ok(h.buy >= 14 - 1e-8)
    if (h.charge) near(h.buy, 0)
  }
  near(question({ targetKW: 500 }).metrics[2][1], 0)
  const { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/64')
  assert.deepEqual(
    question({ targetKW: 0 }).rows.map((r) => r.slice(0, -1)),
    run(study, {}).rows,
  )
}
