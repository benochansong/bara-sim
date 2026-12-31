export default async function ({ assert, near, question, core, out }) {
  let v = 72
  for (const [, next, q, x] of out.rows) {
    near(v + q, next + x)
    v = next
  }
  near(out.metrics[2][1] + out.metrics[3][1], (6 * 16 + 2 * 8) * 3.6)
  near(question({ quiet: 0, waterStart: 0 }).rows[0][4], 0.6)
  near(question({ waterUse: 0, lateUse: 0, waterStart: 100 }).metrics[0][1], 0)
}
