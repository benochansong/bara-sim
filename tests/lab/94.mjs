export default async function ({ assert, near, question, core, out }) {
  const { markers } = await core('lab/cases/94')
  const a = markers(
    [1, 1, 0, 0, 1].map((v, i) => ({
      base: v,
      served: 0,
      hot: { missing: 0 },
      tank: { missing: 0 },
      end: i * 5 + 5,
      offline: false,
    })),
  )
  assert.deepEqual(a.starts, [0, 4])
  near(a.longest, 10)
  assert.deepEqual(
    markers(out.scene).starts,
    out.summary.rows.map((r) => r[0] / 5),
  )
  near(question({ baseScale: 0, load: 0, extra: 0, waterUse: 0, lateUse: 0 }).metrics[1][1], 4320)
}
