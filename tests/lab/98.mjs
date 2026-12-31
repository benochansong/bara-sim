export default async function ({ assert, near, question, core, out }) {
  assert.equal(out.checks.length, 4)
  for (const [i, c] of out.checks.entries()) {
    near(c.first, out.rows.find((r) => r[i + 1] > c.limit + 1e-7)?.[0] ?? 0)
    near(c.actual, out.rows.at(-1)[i + 1])
  }
  near(question({ allowBase: 1e6, allowHeat: 1e6, allowWater: 1e6, limitPeak: 1e5 }).metrics[0][1], 4)
  near(question({ limitPeak: out.metrics[3][1] }).checks[3].first, 0)
  assert.ok(question({ limitPeak: 0 }).checks[3].first > 0)
}
