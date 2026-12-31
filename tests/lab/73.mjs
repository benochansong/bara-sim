export default async function ({ assert, near, question, core, out }) {
  const { screen } = await core('lab/cases/73')
  const a = screen(
    { tolKW: 1, tolPct: 10 },
    [1, 3, 4, 2, 3].map((x) => ({ actual: 10, pvActual: 10, diff: x, pvDiff: x })),
  )
  near(a.longest, 2)
  near(a.count, 3)
  near(a.events[1].net, 0)
  near(question({ tolKW: 500 }).metrics[2][1], 0)
  for (const [, net, x, y] of out.rows) near(net, x - y)
}
