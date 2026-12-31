export default async function ({ assert, near, question, core, out }) {
  for (const [, q, p, d] of out.rows) {
    near(q - p, d)
    assert.ok(d >= 0)
  }
  near(
    out.metrics[2][1],
    out.rows.reduce((s, r) => s + r[3] / 12, 0),
  )
  near(question({ eventLength: 0, gridLimit: 5000 }).metrics[2][1], 0)
}
