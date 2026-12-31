export default async function ({ assert, near, core, question, out }) {
  near(out.metrics[0][1] + out.metrics[1][1], 12 * 9.80665)
  const I = (Math.PI * (0.04 ** 4 - 0.012 ** 4)) / 64
  near(out.rows[100][1], (1e6 * 12 * 9.80665 * 0.8 ** 3) / (48 * 2e11 * I))
  near(out.rows[0][1], 0)
  near(out.rows[200][1], 0)
  near(question({ at: 25 }).metrics[1][1], (12 * 9.80665) / 4)
  assert.throws(() => question({ bore: 40 }))
}
