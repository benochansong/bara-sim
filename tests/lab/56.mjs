export default async function ({ assert, near, question, core, out }) {
  near(out.metrics[0][1], 47.5)
  near(out.metrics[1][1], 8.4)
  near(question({ initialPct: 100, drawA: 0, drawB: 0 }).metrics[2][1], 9)
  near(question({ initialPct: 0, manualPct: 0 }).metrics[3][1], 8.4)
  assert.equal(out.rows.length, 601)
}
