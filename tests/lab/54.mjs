export default async function ({ assert, near, question, core, out }) {
  const { run } = await core('lab/model'),
    { default: duty } = await core('lab/cases/52')
  near(run(duty, { speedPct: out.metrics[0][1] }).metrics[0][1], 14)
  assert.throws(() => question({ rpmMin: 110 }))
  assert.throws(() => question({ flowSet: 400 }))
}
