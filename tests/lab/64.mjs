export default async function ({ assert, near, question, core, out }) {
  let e = 50
  for (const [, next, c, d, loss, buy, sell, cut, load, pv] of out.rows) {
    near(c * d, 0)
    near(next, e + c - d - loss)
    near(pv + buy + d, load + sell + cut + c)
    assert.ok(next >= 10 - 1e-6 && next <= 95 + 1e-6)
    e = next
  }
  near(question({ chargeEff: 100, disEff: 100 }).metrics[3][1], 0)
  near(question({ packKWh: 0 }).metrics[1][1], 0)
  assert.throws(() => question({ socStart: 99 }))
}
