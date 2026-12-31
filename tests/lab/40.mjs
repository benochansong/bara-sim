export default async function ({ assert, near, core, question, out }) {
  near(out.rows[0][1], out.rows[0][2])
  near(out.rows[0][1] / 6, out.rows.at(-1)[1], 1e-5)
  assert.ok(question({ flow: 0 }).rows.every((r) => r[1] === 0 && r[2] === 0))
  near(question({ closing: 0 }).metrics[0][1], out.rows[0][1])
}
