export default async function ({ assert, near, question, core, out }) {
  near(out.transfer.values.packKWh, out.rows.find((r) => r[4])[0])
  const fail = question({ packKW: 0, sunMax: 0 })
  assert.equal(fail.transfer, undefined)
  near(fail.metrics[0][1], 0)
  near(question({ priorityPct: 0 }).transfer.values.packKWh, 0)
  assert.equal(question({ packKWh: 301 }).rows.length, 21)
}
