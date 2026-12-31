export default async function ({ assert, near, question, core, out }) {
  const { rolling } = await core('lab/cases/77')
  assert.deepEqual(rolling([0, 3, 6, 0, 0], 15), [3, 3, 2])
  assert.equal(out.rows.length, 862)
  near(question({ windowMin: 5 }).metrics[1][1], out.metrics[0][1])
  assert.throws(() => question({ windowMin: 17 }))
  near(question({ baseScale: 0 }).metrics[1][1], 0)
}
