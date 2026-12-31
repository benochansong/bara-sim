export default async function ({ assert, near, core, question, out }) {
  near(out.metrics[3][1], 0)
  assert.ok(out.metrics[0][1] > out.metrics[1][1])
  const steady = question({ feed: 15, water: 15, bottom: 15 })
  for (const r of steady.rows) for (const v of r.slice(1, 9)) near(v, 15)
  assert.throws(() => question({ bottom: 80 }))
  assert.throws(() => question({ draw: 500, minutes: 1440, litres: 50 }))
}
