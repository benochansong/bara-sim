import { type Study, ensure, type Field } from '../model'
import { rotorFields, rotor } from './31'
export default {
  id: 34,
  name: 'Rotor run-up|회전체 기동 과도응답',
  note: 'Two-axis linear response · constant acceleration then constant speed.|선형 2축 응답 · 등각가속도 후 정속 운전입니다.',
  fields: [
    ...rotorFields.slice(0, 5),
    ['ramp', 'Run-up time|기동 시간', 's', 1.2, 0.05, 30],
    ['hold', 'Dwell|유지 시간', 's', 0.6, 0, 30],
  ],
  solve(p) {
    const w = (p.rpm * Math.PI) / 30,
      wn = Math.sqrt(p.shaftK / p.disk),
      alpha = w / p.ramp
    const n = Math.max(600, Math.ceil((p.ramp + p.hold) * Math.max(w, wn) * 10))
    ensure(n <= 80000, 'Shorten the time range|시간 범위를 줄이세요')
    const rows: number[][] = []
    let s = [0, 0, 0, 0],
      best = 0,
      time = 0
    for (const [duration, acc] of [
      [p.ramp, alpha],
      [p.hold, 0],
    ]) {
      const steps = Math.ceil((n * duration) / (p.ramp + p.hold)),
        dt = duration / Math.max(steps, 1)
      const start = time
      function derivative(t: number, [x, y, v, u]: number[]) {
        const a = acc ? (alpha * t * t) / 2 : w * (t - p.ramp / 2),
          f = acc ? alpha * t : w
        const c = Math.cos(a),
          b = Math.sin(a),
          d = 2 * wn * p.zeta
        return [
          v,
          u,
          p.ecc * (f * f * c + acc * b) - d * v - wn * wn * x,
          p.ecc * (f * f * b - acc * c) - d * u - wn * wn * y,
        ]
      }
      for (let i = 0; i <= steps; i++) {
        time = start + i * dt
        if (i || !rows.length) {
          rows.push([time, Math.hypot(s[0], s[1]), s[0], s[1], p.rpm * Math.min(time / p.ramp, 1)])
          if (rows.at(-1)![1] > rows[best][1]) best = rows.length - 1
        }
        if (i === steps) break
        const shift = (v: number[], k: number) => s.map((x, j) => x + dt * v[j] * k)
        const a = derivative(time, s),
          b = derivative(time + dt / 2, shift(a, 0.5)),
          c = derivative(time + dt / 2, shift(b, 0.5)),
          d = derivative(time + dt, shift(c, 1))
        s = s.map((x, j) => x + (dt * (a[j] + 2 * b[j] + 2 * c[j] + d[j])) / 6)
      }
    }
    const steady = rotor(p, p.rpm)[1]
    return {
      metrics: [
        ['Peak orbit|최대 반경', rows[best][1], 'µm'],
        ['Peak time|최대 시각', rows[best][0], 's'],
        ['Steady orbit|정상 반경', steady, 'µm'],
        ['Final deviation|최종 편차', rows.at(-1)![1] - steady, 'µm'],
      ],
      columns: [
        ['Time|시간', 's'],
        ['Radius|반경', 'µm'],
        ['X', 'µm'],
        ['Y', 'µm'],
        ['Speed|회전수', 'rpm'],
      ],
      rows,
    }
  },
} satisfies Study
