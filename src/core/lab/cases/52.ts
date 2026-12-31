import { type Study, type Values, ensure, grid } from '../model'
import { sample, rig, speed } from './51'
import { system } from './37'
import { example, type Curve } from '../sources'
export function intersection(p: Values, c: Curve, n: number, s: number) {
  const lo = c[0][0] * s * n,
    hi = c[c.length - 1][0] * s * n
  const at = (q: number) => {
    const d = sample(c, q / n, s, p.rho),
      pipe = system(p, q)
    return { ...d, q, kw: d.kw * n, pipe, margin: d.head - pipe }
  }
  if (at(lo).margin < -1e-8 || at(hi).margin > 1e-8) return
  let a = lo,
    b = hi
  for (let i = 0; i < 64; i++) {
    const m = (a + b) / 2
    if (at(m).margin > 0) a = m
    else b = m
  }
  const d = at((a + b) / 2)
  ensure(Math.abs(d.margin) < 1e-6, 'Residual too large|교점 잔차 초과')
  return { d, lo, hi, at }
}
export const outside =
  'No duty point inside curve · check speed and head|시험 범위에 운전점이 없습니다. 속도와 양정을 확인하세요.'
export default {
  id: 52,
  name: 'Measured duty|시험곡선 운전점',
  note: 'One pump at fixed speed. Compare measured and pipe head over the tested range.|단일 펌프의 지정 속도에서 시험 양정과 배관 요구 양정을 비교합니다.',
  fields: [...rig, speed],
  solve(p, { curve: c = example }) {
    const match = intersection(p, c, 1, p.speedPct / 100)
    ensure(match, outside)
    const { d, lo, hi, at } = match
    return {
      pair: [1, 2],
      metrics: [
        ['Flow|운전 유량', d.q, 'L/s'],
        ['Head|양정', d.head, 'm'],
        ['Efficiency|효율', d.eta, '%'],
        ['Electric power|입력전력', d.kw, 'kW'],
      ],
      columns: [
        ['Flow|유량', 'L/s'],
        ['Pump head|펌프 양정', 'm'],
        ['System head|요구 양정', 'm'],
        ['Margin|양정 차', 'm'],
        ['Power|전력', 'kW'],
      ],
      rows: grid(160, (u) => {
        const a = at(lo + (hi - lo) * u)
        return [a.q, a.head, a.pipe, a.margin, a.kw]
      }),
    }
  },
} satisfies Study
