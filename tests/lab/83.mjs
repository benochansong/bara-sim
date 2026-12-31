export default async function ({ assert, near, question, core, out }) {
  assert.throws(() => question({ eventLength: 30000 }))
  assert.throws(() => question({ eventStart: 1 }))
  assert.throws(() => question({ waterFirst: 0.5 }))
  const { plant } = await core('lab/cases/83'),
    { inputsFor } = await core('lab/model'),
    { default: study } = await core('lab/cases/83')
  const a = plant(inputsFor(study, {}), {})
  assert.equal(a.filter((h) => h.offline).length, 60)
  for (const h of a) {
    near(h.error, 0)
    if (h.offline) near(h.buy + h.sell, 0)
  }
  const dark = question({ gridLimit: 0, sunScale: 0, packKWh: 0 })
  near(dark.metrics[0][1], 1107.97, 0.01)
  for (const r of dark.rows) near(r[4] + r[5], 0)
  near(question({ eventLength: 0 }).metrics[0][1], 0)
}
