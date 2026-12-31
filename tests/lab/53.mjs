export default async function ({ assert, near, question, core, out }) {
  assert.throws(() => question({ pumpCount: 2.2 }))
  assert.throws(() => question({ rise: 200 }))
  for (const [n, q, each, kw, h, e] of out.rows) {
    near(n * each, q)
    near(e * 3.6 * q, kw)
    assert.ok(h > 0)
  }
  assert.ok(out.rows[1][1] > out.rows[0][1] && out.rows[1][1] < 2 * out.rows[0][1])
}
