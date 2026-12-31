export default async function ({ assert, near, question, core, out }) {
  near(question({ sunMax: 0 }).metrics[0][1], 0)
  near(out.rows[0][1], 0)
  near(out.rows[11][1], out.rows[12][1])
  const limited = question({ acMax: 2 })
  assert.ok(limited.metrics[2][1] > 0)
  near(limited.metrics[1][1] * 0.96, limited.metrics[0][1] + limited.metrics[2][1])
  assert.ok(question({ airC: 40 }).metrics[0][1] < out.metrics[0][1])
}
