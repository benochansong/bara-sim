export default async function ({ assert, near, core, question, out }) {
  for (const row of out.rows) {
    near(row[2], 0)
    near(row[4], 0)
  }
  const single = question({ ub: 0, angleA: 0, fraction: 50 })
  near(single.metrics[0][1], 2.4)
  near(single.metrics[1][1], 180)
  near(single.metrics[2][1], 2.4)
  near(single.rows[0][2], single.rows[0][1] / 2)
}
