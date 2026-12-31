export default async function ({ assert, near, core, question, out }) {
  const { orders } = await core('lab/cases/35')
  near(
    orders(Array.from({ length: 512 }, (_, i) => 3 * Math.sin((4 * Math.PI * i) / 32)))[32][1],
    3,
    0.001,
  )
  near(out.metrics[2][1], 1)
  near(out.rows[1][0], 1 / 16)
  assert.throws(() => question({ turns: 3 }))
  assert.throws(() => question({ rpm: 0 }))
}
