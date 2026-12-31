export default async function ({ assert, near, question, core, out }) {
  near(out.metrics[1][1], Math.min(...out.rows.map((r) => r[1])))
  for (let i = 2; i <= 5; i++) near(Math.min(...out.rows.map((r) => r[i])), 0)
  for (const r of out.rows) near(r[1], Math.max(...r.slice(2, 6)))
  assert.equal(question({ leadMin: 0 }).rows.length, 6)
  near(out.transfer.values.leadMin, out.rows[out.metrics[0][1]][6])
}
