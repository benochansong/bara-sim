export default async function ({ assert, near, core, question, out }) {
  const [d, h] = out.metrics.map((x) => x[1])
  near((Math.PI * d * d * h) / 4, 1.5)
  near(question({ insulate: 0 }).metrics[2][1], 8 * Math.PI * d * (h + d / 2))
  near(question({ water: 15 }).metrics[3][1], 0)
  assert.ok(out.rows.at(-1)[1] < out.rows[0][1])
}
