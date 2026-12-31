export default async function ({ assert, near, core, question, out }) {
  const { archive, restore, documentHTML } = await core('lab/review')
  const { catalog } = await core('lab/catalog')
  const { inputsFor } = await core('lab/model')
  const study = catalog.find((s) => s.id === 50),
    p = inputsFor(study, {})
  const file = archive(study, p, out)
  const raw = JSON.parse(file)
  assert.equal(raw.trials.rows.length, 200)
  raw.results.rows[0][1] = 1e10
  const rebuilt = question(restore(study, JSON.stringify(raw)))
  assert.deepEqual(rebuilt.rows, out.rows)
  for (const row of out.rows) {
    near(row[7], 0)
    near(row[1] + row[3], row[2])
  }
  near(out.metrics[2][1], out.review.nominal.before.cost - out.review.nominal.after.cost)
  assert.equal(question({ hp: 0, fill: 0 }).metrics[3][1], 24)
  assert.equal(question({ hp: 0, fill: 0, shortLimit: 100 }).metrics[3][1], 0)
  for (const edit of [
    (o) => (o.version = 2),
    (o) => (o.units.hot = 'F'),
    (o) => (o.inputs.hot = 5),
    (o) => (o.inputs.fake = 1),
    (o) => delete o.inputs.hp,
  ]) {
    const copy = structuredClone(raw)
    edit(copy)
    assert.throws(() => restore(study, JSON.stringify(copy)))
  }
  const report = documentHTML(study, p, out, true, '<script>test</script>')
  assert.ok(!report.includes('<script>') && report.includes('&lt;script&gt;') && report.includes('설비'))
}
