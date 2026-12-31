import { factor } from '../numerical/matrix'
import { check } from '../numerical/scalar'
import type { Model } from './model'

export function modes(c: Model) {
  const m = c.stages.map((s) => s.mass),
    k = c.stages.map((s) => s.stiffness),
    total = m.reduce((a, b) => a + b)
  // Scale K by M^(-1/2) on both sides. The base is fixed.
  const A = m.map((a, i) =>
    m.map((b, j) =>
      i === j
        ? (k[i] + (k[i + 1] ?? 0)) / a
        : Math.abs(i - j) === 1
          ? -k[Math.max(i, j)] / Math.sqrt(a * b)
          : 0,
    ),
  )
  const eig = factor(A, 'Eigen')
  return eig.diagonal
    .map((lambda, i) => {
      check(lambda > 0, 'EIGEN')
      const shape = m.map((v, j) => eig.left[j][i] / Math.sqrt(v))
      const participation = shape.reduce((s, v, j) => s + v * m[j], 0)
      return {
        w: Math.sqrt(lambda),
        hz: Math.sqrt(lambda) / (2 * Math.PI),
        shape,
        fraction: participation ** 2 / total,
      }
    })
    .sort((a, b) => a.w - b.w)
}

export function transient(c: Model, collectStages = true) {
  const modal = modes(c),
    dt = 1 / c.rate,
    n = c.rate * c.duration
  const required = Math.max(modal.at(-1)!.hz, c.drive === 'sine' ? c.frequency : 0)
  check(c.rate >= 12 * required, 'RATE')
  check(c.drive !== 'pulse' || c.pulse >= 2 * dt, 'PULSE')
  const load = (t: number) =>
    c.drive === 'release'
      ? 0
      : c.drive === 'pulse'
        ? t < c.pulse
          ? c.force
          : 0
        : c.force * Math.sin(2 * Math.PI * c.frequency * t)
  const x = Array(n + 1).fill(0) as number[],
    v = x.slice(),
    a = x.slice(),
    spring = x.slice(),
    time = x.map((_, i) => i * dt),
    force = time.map(load)
  const tracks = collectStages ? c.stages.map(() => ({ x: x.slice(), v: v.slice() })) : []
  let initial = 0,
    work = 0,
    loss = 0,
    final = 0
  for (const { w, shape } of modal) {
    const b = shape[c.source],
      d = 2 * c.damping * w,
      k = w * w
    let q = c.drive === 'release' ? b * c.stages[c.source].mass * c.offset * 0.001 : 0
    let u = 0,
      g = b * force[0] - k * q
    initial += 0.5 * k * q * q
    const probe = shape[c.sensor],
      coupling = (probe - (shape[c.sensor - 1] ?? 0)) * c.stages[c.sensor].stiffness
    for (let i = 0; i <= n; i++) {
      if (i) {
        // Average acceleration (gamma = 1/2, beta = 1/4) and discrete work balance.
        const predicted = q + dt * u + 0.25 * dt * dt * g,
          speed = u + 0.5 * dt * g
        const next = (b * force[i] - d * speed - k * predicted) / (1 + 0.5 * d * dt + 0.25 * k * dt * dt)
        const value = predicted + 0.25 * dt * dt * next,
          rate = speed + 0.5 * dt * next
        work += 0.5 * b * (force[i] + force[i - 1]) * (value - q)
        loss += dt * d * ((rate + u) / 2) ** 2
        q = value
        u = rate
        g = next
      }
      for (let j = 0; j < tracks.length; j++) {
        tracks[j].x[i] += shape[j] * q
        tracks[j].v[i] += shape[j] * u
      }
      x[i] += probe * q
      v[i] += probe * u
      a[i] += probe * g
      spring[i] += coupling * q
    }
    final += 0.5 * (u * u + k * q * q)
  }
  const error = initial + work - loss - final
  check(Math.abs(error) <= 1e-7 * Math.max(1, initial, Math.abs(work), loss, final), 'ENERGY')
  return { tracks, modal, time, force, x, v, a, spring, initial, work, loss, final, error }
}
export type Response = ReturnType<typeof transient>
export function traceCSV(r: Response) {
  return [
    't_s,force_N,x_m,v_m_s,a_m_s2,spring_N',
    ...r.time.map((t, i) => [t, r.force[i], r.x[i], r.v[i], r.a[i], r.spring[i]].join(',')),
  ].join('\r\n')
}
