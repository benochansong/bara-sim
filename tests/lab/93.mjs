export default async function ({ assert, near, question, core, out }) {
  near(
    out.metrics[0][1],
    out.metrics.slice(1).reduce((a, b) => a + b[1], 0),
  )
  for (const [, pv, use, cut, sell, buy, , off] of out.rows) {
    near(pv, use + cut + sell)
    if (off) near(sell + buy, 0)
  }
  near(question({ sunScale: 0 }).metrics[1][1], 0)
}
