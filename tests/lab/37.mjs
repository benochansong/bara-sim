export default async function ({ assert, near, core, question, out }) {
  const [q, h, a, b] = out.metrics.map((m) => m[1])
  near(a, b * 0.78)
  near(40 * (1 - (q / 22) ** 2), h)
  near(question({ speedPct: 80 }).rows[0][2], 25.6)
  assert.throws(() => question({ rise: 50 }))
}
