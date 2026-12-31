export default async function ({ assert, near, question, core, out }) {
  assert.equal(out.scene.length, out.rows.length)
  for (const x of out.scene) {
    near(x.waterPct, x.tank.next / 1.2)
    near(x.soc, x.b.e)
    near(x.hot.temp, 35 + x.heatPct / 4)
    for (const v of [x.waterPct, x.heatPct, x.soc]) assert.ok(v >= -1e-7 && v <= 100 + 1e-7)
  }
  near(question({ packKWh: 0 }).metrics[2][1], 0)
}
