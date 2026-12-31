export default async function ({ assert, near, question, core, out }) {
  near(out.metrics[0][1] / 200, out.metrics[1][1])
  near(out.metrics[0][1] * 18, out.metrics[3][1])
  near(question({ fadeRate: 0 }).metrics[2][1], 0)
  near(question({ packKWh: 0 }).metrics[1][1], 0)
  const { wear } = await core('lab/cases/79')
  near(wear({ packKWh: 1, fadeRate: 1, wearRate: 0 }, 200).fade, 1)
  for (const [i, row] of out.rows.entries()) if (i) assert.ok(row[1] >= out.rows[i - 1][1])
}
