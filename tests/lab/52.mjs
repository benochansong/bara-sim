export default async function ({ assert, near, question, core, out }) {
  const { system } = await core('lab/cases/37'),
    { inputsFor } = await core('lab/model'),
    { default: study } = await core('lab/cases/52')
  near(system(inputsFor(study, {}), out.metrics[0][1]), out.metrics[1][1])
  assert.ok(out.rows[0][3] > 0 && out.rows.at(-1)[3] < 0)
  assert.throws(() => question({ rise: 100 }))
}
