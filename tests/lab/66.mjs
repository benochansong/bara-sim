export default async function ({ assert, near, question, core, out }) {
  assert.throws(() => question({ blackoutAt: 20 }))
  assert.throws(() => question({ blackoutH: 1.5 }))
  const dark = question({ blackoutAt: 0, blackoutH: 24, packKWh: 0, sunMax: 0 })
  near(
    dark.metrics[0][1],
    dark.bus.reduce((s, h) => s + h.load, 0),
  )
  for (const h of out.bus) {
    if (h.offline) near(h.buy + h.sell, 0)
    else near(h.shed, 0)
    near(h.residual, 0)
    if (h.t) near(h.stored, out.bus[h.t - 1].next)
  }
}
