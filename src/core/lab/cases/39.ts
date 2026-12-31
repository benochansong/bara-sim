import { type Study, ensure, type Values, type Field } from '../model'
import pipe from './36'
export const surgeFields: Field[] = [
  pipe.fields[0],
  pipe.fields[1],
  pipe.fields[2],
  pipe.fields[6],
  ['wave', 'Wave speed|파속', 'm/s', 1000, 10, 3000],
]
export function wave(p: Values, closing: number, cosine: boolean) {
  const n = 40,
    dt = p.length / (n * p.wave),
    round = 2 * n * dt,
    Z = (p.rho * p.wave) / 1000
  const u = (0.004 * p.flow) / (Math.PI * (p.diam * 0.001) ** 2),
    jump = Z * u
  ensure(
    (!closing || closing >= 2 * dt) && closing <= 20 * round,
    'Select 0 or 0.025–20 round trips|0 또는 왕복 시간의 0.025~20배를 입력하세요',
  )
  const P = new Float64Array(n + 1),
    V = new Float64Array(n + 1).fill(u),
    A = P.slice(),
    B = V.slice()
  const rows: number[][] = []
  let high = 0,
    low = 0
  for (let j = 0; j <= Math.ceil(closing / dt) + 4 * n; j++) {
    const t = j * dt
    if (j) {
      for (let i = 0; i <= n; i++) {
        const a = P[i - 1] + Z * V[i - 1],
          b = P[i + 1] - Z * V[i + 1]
        if (i === 0) {
          A[i] = 0
          B[i] = -b / Z
        } else if (i < n) {
          A[i] = (a + b) / 2
          B[i] = (a - b) / (2 * Z)
        } else A[i] = a
      }
      P.set(A)
      V.set(B)
    } else P[n] = jump
    const ratio = closing ? Math.min(1, t / closing) : 1
    V[n] = u * (cosine ? 0.5 + 0.5 * Math.cos(Math.PI * ratio) : 1 - ratio)
    P[n] -= Z * V[n]
    rows.push([t, P[n], P[n / 2], V[n], V[0]])
    high = Math.max(high, P[n])
    low = Math.min(low, P[n])
  }
  return { rows, high, low, round, jump }
}
export default {
  id: 39,
  name: 'Pressure waves|배관 수격 과도응답',
  note: 'Pressure changes only · frictionless, constant wave speed, prescribed velocity. No cavitation model.|압력 변화량 전용 · 마찰 무시, 일정 파속, 유속 지정. 공동 현상은 포함하지 않습니다.',
  fields: [...surgeFields, ['closing', 'Closing time|폐쇄 시간', 's', 0.3, 0, 200]],
  solve(p) {
    const r = wave(p, p.closing, false)
    return {
      metrics: [
        ['Valve maximum|밸브 최고 Δp', r.high, 'kPa'],
        ['Valve minimum|밸브 최저 Δp', r.low, 'kPa'],
        ['Round trip|왕복 시간', r.round, 's'],
        ['Joukowsky', r.jump, 'kPa'],
      ],
      columns: [
        ['Time|시간', 's'],
        ['Valve Δp|밸브 Δp', 'kPa'],
        ['Midpoint Δp|중간 Δp', 'kPa'],
        ['Valve velocity|밸브 유속', 'm/s'],
        ['Inlet velocity|입구 유속', 'm/s'],
      ],
      rows: r.rows,
    }
  },
} satisfies Study
