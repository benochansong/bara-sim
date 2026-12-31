export default async function ({ assert, near, question, core, out }) {
  const { sample } = await core('lab/cases/51')
  const { example, header, readCurve, sources } = await core('lab/sources')
  const file = header + '\r\n' + example.join('\r\n')
  assert.deepEqual(readCurve(file), example)
  assert.throws(() => readCurve(file.replace('Lps', 'gpm')))
  for (const row of ['1,5,60', '25,4,60', '25,3,101', '25,0,20', '25,,40'])
    assert.throws(() => readCurve(file + '\n' + row))
  assert.throws(() => question({ benchFlow: 1 }))
  near(out.metrics[0][1], 27)
  near(out.metrics[1][1], 79)
  near(sample(example, 7, 0.5, 998).kw, out.metrics[2][1] / 8)
  const { run } = await core('lab/model'),
    { default: study } = await core('lab/cases/51')
  near(
    run(study, {}, sources.parse({ curve: example.map(([q, h, e]) => [q, h * 2, e]) })).metrics[0][1],
    54,
  )
}
