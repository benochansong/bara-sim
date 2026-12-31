export default async function ({ assert, near, core, question, out }) {
  near(out.metrics[3][1], 0)
  near(question({ feed: 15, water: 15, heater: 0 }).metrics[0][1], 15)
  const cold = question({ heater: 0, draw: 0 })
  near(cold.metrics[0][1], 15 + 45 * Math.exp((-3.79491 * 12 * 3600) / (1500 * 4180)), 0.0001)
  assert.throws(() => question({ heater: 500, litres: 50 }))
}
