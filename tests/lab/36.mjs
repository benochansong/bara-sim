export default async function ({ assert, near, core, question, out }) {
  const { loss } = await core('lab/cases/36')
  const p = { diam: 100, length: 50, rho: 1000, mu: 1, rough: 0, local: 0 }
  near(loss(p, 0)[0], 0)
  near(loss(p, 0.01)[0] * 1000 * 9.80665, (128 * 0.001 * 50 * 0.00001) / (Math.PI * 0.1 ** 4), 1e-9)
  assert.ok(out.rows.every((v, i, a) => !i || v[1] >= a[i - 1][1]))
  assert.throws(() => question({ rough: 2, diam: 10 }))
}
