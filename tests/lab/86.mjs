export default async function ({ assert, near, question, core, out }) {
  const { episodes } = await core('lab/cases/86')
  const x = episodes(
    [1, 1, 0, 0, 1].map((v, i) => ({
      end: i * 5 + 5,
      base: v,
      served: 0,
      hot: { missing: v },
      tank: { missing: 0 },
      dt: 1 / 12,
      offline: false,
    })),
  )
  near(x.together, 15)
  near(x.spans[0][0], 0)
  near(x.spans.at(-1)[1], 25)
  near(out.metrics[1][1], out.rows.filter((r) => r[1]).length * 5)
  near(question({ baseScale: 0, load: 0, extra: 0, waterUse: 0, lateUse: 0 }).metrics[0][1], 0)
}
