export default async function ({ assert, near, question, core, out }) {
  for (const [, load, pv, buy, sell, cut, , res] of out.rows) {
    near(load + sell + cut, pv + buy)
    near(buy * sell, 0)
    near(res, 0)
  }
  near(question({ saleCap: 0 }).metrics[1][1], 0)
  const noSun = question({ pvRated: 0 })
  near(
    noSun.metrics[0][1],
    out.rows.reduce((s, r) => s + r[1], 0),
  )
  near(
    out.metrics[3][1],
    out.rows.reduce((s, r) => s + r[6], 0),
  )
}
