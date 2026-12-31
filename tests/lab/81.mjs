export default async function ({ assert, near, question, core, out }) {
  const off = question({ hp: 0, fill: 0 })
  near(off.metrics[3][1], 4 * 24 + 7 * 14)
  near(question({ load: 0, extra: 0 }).metrics[3][1], 0)
  let e = ((1500 * 4180 * 25) / 3600000) * 0.5

  for (const [, next, , , gen, use, loss] of out.rows) {
    near(e + gen, next + use + loss)
    e = next
  }
  assert.throws(() => question({ cold: 55, hot: 45 }))
}
