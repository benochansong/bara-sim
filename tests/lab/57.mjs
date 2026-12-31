export default async function ({ assert, near, question, core, out }) {
  assert.throws(() => question({ lowPct: 65 }))
  near(out.rows[50][2], 0)
  near(out.rows[51][2], 30)
  const empty = question({ initialPct: 0, drawA: 0, drawB: 0 })
  near(empty.metrics[0][1], 1)
  assert.ok(empty.rows.at(-1)[1] >= 65 && empty.rows.at(-1)[1] < 66)
  near(question({ initialPct: 100, drawA: 0, drawB: 0 }).metrics[1][1], 0)
}
