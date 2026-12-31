export default async function ({ assert, near, question, core, out }) {
  assert.equal(out.rows.length, 36)
  assert.equal(out.rows.filter((x) => x[8]).length, 1)
  for (const [i, s, , , a, b, c, d] of out.rows) {
    near(s, Math.max(a + 20 * c, b + 20 * d))
    if (i > 1) assert.ok(out.rows[i - 2][1] <= s)
  }
  assert.equal(out.transfer.id, 59)
  near(out.transfer.values.gainP, out.rows[0][2])
  assert.ok(out.metrics[3][1] >= 0)
  for (const r of question({ biasPct: 0 }).rows) near(r[4], r[5])
}
