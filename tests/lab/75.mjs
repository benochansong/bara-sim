export default async function ({ assert, near, question, core, out }) {
  const { saveAudit, loadAudit, auditHTML } = await core('lab/audit'),
    { default: study } = await core('lab/cases/75'),
    { demoMeter, example } = await core('lab/sources'),
    { run } = await core('lab/model')
  const raw = JSON.parse(saveAudit(study, {}, {}, out))
  raw.result.rows[0][1] = 12345
  const back = loadAudit(study, JSON.stringify(raw))
  assert.deepEqual(run(study, back.values, back.sources).rows, out.rows)
  for (const mutate of [
    (a) => (a.format = 'x'),
    (a) => (a.version = 8),
    (a) => (a.inputs.siteBase = -1),
    (a) => (a.units.sunMax = 'W'),
    (a) => (a.inputs.blackoutAt = 23),
    (a) => (a.inputs.extraKey = 1),
    (a) => a.meter.pop(),
    (a) => (a.curve[0][1] = -1),
    (a) => (a.meter[1][2] += 1),
    (a) => delete a.meterOrigin,
  ]) {
    const bad = structuredClone(raw)
    mutate(bad)
    assert.throws(() => loadAudit(study, JSON.stringify(bad)))
  }
  const sources = { curve: example, meter: demoMeter }
  assert.deepEqual(loadAudit(study, saveAudit(study, {}, sources, out)).sources, sources)
  near(out.audit.flags.length, out.metrics[2][1])
  for (const i of [2, 3]) {
    const [load, pv, buy, sell, cut, delta, loss, gap, other] = out.audit.ledger.map((r) => r[i])
    near(load - gap - other + sell + cut + delta + loss, buy + pv)
  }
  for (const ko of [false, true]) {
    const html = auditHTML(study, {}, out, ko, '<script>abc</script>')
    assert.ok(html.includes(ko ? '사업장 운전 검토' : 'Site audit'))
    assert.ok(!html.includes('<script>') && html.includes('&lt;script&gt;'))
  }
}
