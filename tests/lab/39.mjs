export default async function ({ assert, near, core, question, out }) {
  const r = question({ closing: 0 }),
    j = r.metrics[3][1]
  near(r.rows[0][1], j)
  near(r.rows[80][1], -j)
  near(r.rows[40][2], j)
  near(question({ flow: 0 }).metrics[0][1], 0)
  assert.throws(() => question({ closing: 0.00001 }))
}
