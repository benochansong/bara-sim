export default async function ({ assert, near, core, question, out }) {
  const crit = out.metrics[0][1]
  near(out.rows[0][1], 0)
  near(question({ rpm: crit }).metrics[1][1], 40 / (2 * 0.06))
  near(question({ rpm: crit }).metrics[2][1], 90)
  near(question({ ecc: 0 }).metrics[3][1], 0)
  assert.throws(() => question({ rpm: 5000, top: 200 }))
}
