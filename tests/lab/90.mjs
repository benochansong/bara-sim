export default async function ({ assert, near, question, core, out }) {
  const { dominates } = await core('lab/cases/90')
  assert.ok(dominates([1, 2], [2, 2]))
  assert.ok(!dominates([1, 2], [1, 2]))
  assert.ok(!dominates([1, 3], [3, 1]))
  assert.ok(out.metrics[1][1] > 0)
  for (const row of out.rows)
    near(row[3], +!out.rows.some((r) => dominates(r.slice(1, 3), row.slice(1, 3))))
}
