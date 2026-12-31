export default async function ({ assert, near, question, core, out }) {
  const { controller } = await core('lab/cases/58')
  const pi = controller({ setPct: 50, gainP: 4, gainI: 0.4, feedMax: 20 })
  for (let i = 0; i < 200; i++) near(pi(0), 20)
  near(pi(50), 0)
  assert.ok(out.metrics[1][1] < question({ gainI: 0 }).metrics[1][1])
  near(question({ gainP: 0, gainI: 0 }).metrics[2][1], 600)
  for (const row of out.rows) assert.ok(row[2] >= 0 && row[2] <= 30)
}
