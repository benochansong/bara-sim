export default async function ({ assert, near, question, core, out }) {
  assert.throws(() => question({ restartPct: 82 }))
  assert.throws(() => question({ faultSec: 5.1 }))
  assert.ok(out.metrics[1][1] > 0)
  for (const r of out.rows) if (r[8]) near(r[2], 0)
  const clean = question({ biasPct: 0, sensorSec: 0, stopPct: 100 })
  near(clean.metrics[0][1], 0)
  near(clean.metrics[1][1], 0)
  near(question({ initialPct: 99 }).rows[1][8], 1)
}
