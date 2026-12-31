export default async function ({ assert, near, question, core, out }) {
  const flat = question({ stressBase: 0, stressPV: 0 })
  near(flat.metrics[2][1], 0)
  near(out.rows[3][6], 1.2)
  near(out.rows[3][7], 0.7)
  const { default: study } = await core('lab/cases/87'),
    { run } = await core('lab/model')
  near(run(study, { baseScale: 120, sunScale: 70 }).metrics[3][1], out.rows[3][1])
  near(Math.max(...out.rows.map((r) => r[1])), out.metrics[1][1])
}
