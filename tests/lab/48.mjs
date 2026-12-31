export default async function ({ assert, near, core, question, out }) {
  assert.ok(out.metrics[1][1] <= out.metrics[0][1])
  assert.equal(out.rows.length, 24)
  let cost = 0,
    unmet = 0,
    prev = out.rows[0][8] / 2
  for (const row of out.rows) {
    cost += row[4] * row[7]
    unmet += row[6]
    assert.ok(row[1] >= 0 && row[1] <= row[8] + 1e-7)
    assert.ok(prev + row[3] - row[5] - row[1] >= -1e-7)
    prev = row[1]
  }
  near(out.metrics[2][1], cost)
  near(out.metrics[1][1], cost + unmet * 1500 + Math.max(out.rows[0][8] / 2 - prev, 0) * 100)
  near(question({ hp: 0 }).metrics[1][1], question({ hp: 0 }).metrics[0][1])
}
