export default async function ({ assert, near, core, question, out }) {
  near(out.metrics[3][1], 0)
  assert.equal(out.rows.length, 288)
  assert.ok(out.rows.every((r) => r[1] >= 0 && r[1] <= out.metrics[0][1] + 1e-8 && r[5] >= 1))
  near(question({ hp: 0 }).metrics[1][1], 0)
  assert.ok(question({ hp: 0 }).metrics[2][1] > 0)
  assert.throws(() => question({ cold: 70 }))
}
