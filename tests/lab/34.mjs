export default async function ({ assert, near, core, question, out }) {
  near(question({ ecc: 0 }).metrics[0][1], 0)
  near(question({ hold: 1 }).metrics[3][1], 0, 0.005)
  near(out.rows.at(-1)[4], 3000)
  assert.throws(() => question({ hold: 30, rpm: 60000 }))
}
