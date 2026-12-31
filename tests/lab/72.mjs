export default async function ({ assert, near, question, core, out }) {
  const { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/72')
  const meter = out.rows.map(([end, , , model]) => [end, model + 3 + (end > 8 && end <= 18 ? 5 : 0), 0])
  const check = () => run(study, {}, { meter }).metrics.map((m) => m[1])
  let [base, shift, , after] = check()
  near(base, 12)
  near(shift, 20)
  near(after, 0)
  meter[3][1] += 90
  const changed = check()
  near(changed[0], 12)
  near(changed[1], 20)
  assert.ok(changed[3] > 30)
  for (const r of meter) r[1] = 0
  near(check()[0], 0)
  near(check()[1], 0)
  for (const r of meter) r[1] = 5000
  near(check()[0], 1000)
  near(check()[1], 1000)
}
