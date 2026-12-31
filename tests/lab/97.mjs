export default async function ({ assert, near, question, core, out }) {
  const { balances, default: study } = await core('lab/cases/97'),
    { prepared } = await core('lab/cases/84'),
    { inputsFor } = await core('lab/model')
  const p = inputsFor(study, {}),
    a = prepared(p, {})
  for (const m of out.metrics) near(m[1], 0, 1e-9)
  a[0].buy += 12
  a[5].b.e += 2
  a[10].hot.loss += 3
  a[15].tank.served += 4
  balances(p, a).max.forEach((v, i) => near(v, i + 1))
  near(balances(p, a).running[1], 0)
}
