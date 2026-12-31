export default async function ({ assert, near, question, core, out }) {
  const r = out.rows.at(-1)
  for (const [i, v] of [r[1] - r[2], ...r.slice(3)].entries()) near(v, out.metrics[i][1])
  for (const m of question({ leadMin: 0 }).metrics) near(m[1], 0)
  for (const m of question({ eventLength: 0 }).metrics) near(m[1], 0)
  assert.equal(out.summary.rows.length, 2)
}
