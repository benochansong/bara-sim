export default async function ({ assert, near, core, question, out }) {
  const flat = question({ night: 100, normal: 100, peakTariff: 100 })
  near(flat.metrics[1][1], 0)
  const energy = flat.rows.reduce((s, v) => s + v[4], 0)
  near(flat.metrics[0][1], energy * 100)
  near(flat.metrics[2][1], energy * 0.4)
  near(question({ carbon: 0 }).metrics[2][1], 0)
  near(out.rows.at(-1)[2], out.metrics[0][1])
}
