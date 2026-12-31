export default async function ({ assert, near, core, question, out }) {
  assert.equal(out.rows.length, 81)
  near(out.rows[0][0], 500)
  near(out.rows.at(-1)[0], 6000)
  assert.equal(question({ hp: 0, allow: 0 }).metrics[0][1], 0)
  assert.equal(question({ allow: 1000 }).metrics[0][1], 81)
  for (const row of out.rows) near(row[1], row[2] + row[3])
  assert.throws(() => question({ minVol: 6000 }))
}
