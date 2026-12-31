export default async function ({ assert, near, question, core, out }) {
  near(out.rows.at(-1)[1], out.metrics[3][1])
  near(
    out.metrics[3][1],
    out.metrics.slice(0, 3).reduce((a, b) => a + b[1], 0),
  )
  const no = question({
    baseCost: 0,
    heatCost: 0,
    waterCost: 0,
    wearRate: 0,
    debitWater: 0,
    debitKWh: 0,
  })
  near(no.metrics[0][1], no.metrics[3][1])
  assert.ok(out.rows.slice(0, -1).every((r) => !r.at(-1)))
}
