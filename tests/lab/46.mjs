export default async function ({ assert, near, core, question, out }) {
  assert.equal(out.rows.length, 24)
  let E = ((1500 * 4180 * 25) / 36e5) * 0.5
  for (const [t, kw, hp, pump, delivered, unmet, blocked, next, input, loss] of out.rows) {
    near(kw, hp + pump)
    near(E + input - delivered - loss, next)
    E = next
    assert.ok(unmet >= blocked - 1e-9)
  }
  const limited = question({ drop: 0.1 })
  assert.ok(limited.rows.some((r) => r[6] > 0))
  assert.ok(limited.metrics[3][1] > out.metrics[3][1])
  near(
    question({ load: 0, extra: 0 }).rows.reduce((s, r) => s + r[3], 0),
    0,
  )
  assert.throws(() => question({ rise: 100 }))
}
