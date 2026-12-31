export default async function ({ assert, near, core, question, out }) {
  const zero = question({ loadSpread: 0, hpSpread: 0 })
  assert.ok(zero.rows.every((r) => r[1] === zero.rows[0][1]))
  const { dispatch } = await core('lab/cases/48')
  const { catalog } = await core('lab/catalog')
  const { inputsFor } = await core('lab/model')
  near(
    zero.rows[0][1],
    dispatch(
      inputsFor(
        catalog.find((s) => s.id === 48),
        {},
      ),
    ).after.score,
    1e-5,
  )
  assert.deepEqual(question().rows, out.rows)
  assert.notDeepEqual(question({ seed: 7 }).rows, out.rows)
  assert.ok(out.metrics[1][1] >= out.metrics[0][1])
  assert.throws(() => question({ seed: 0.5 }))
}
