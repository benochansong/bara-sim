export default async function ({ assert, near, question, core, out }) {
  const { demoSeries } = await core('lab/sources')
  let e = 50,
    q = 0
  for (const [i, [, y, , net, next, loss]] of out.rows.entries()) {
    near(e, next + loss + y / 12)
    near(net + y, demoSeries[i][1] - demoSeries[i][2])
    assert.ok(Math.abs(y) <= 10 + Math.max(0, Math.sign(y) * q) + 1e-7)
    e = next
    q = y
  }
  near(question({ rateKW: 0 }).metrics[1][1], 50)
  assert.throws(() => question({ socFloor: 60 }))
}
