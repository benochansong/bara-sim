export default async function ({ assert, near, core, question, out }) {
  const p = question({ diamB: 100, lengthB: 200, valveB: 3 })
  near(p.metrics[1][1], p.metrics[2][1])
  for (const [q, a, b] of out.rows) near(q, a + b)
  assert.ok(question({ valveB: 100 }).metrics[2][1] < out.metrics[2][1])
  assert.throws(() => question({ diamB: 10, rough: 1 }))
}
