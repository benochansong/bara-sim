export default async function ({ assert, near, question, core, out }) {
  near(out.metrics[0][1], out.rows.at(-1)[5])
  near(out.metrics[1][1], out.rows.at(-1)[6])
  for (const h of out.scene) {
    near(h.hot.heat, h.dt * h.hp * h.hot.cop)
    assert.equal(h.pump > 1e-7, h.tank.pumped > 1e-6)
  }
  near(question({ hp: 0 }).metrics[2][1], 0)
}
