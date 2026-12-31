import { type Study, type Values, type Field, grid, ensure } from '../model'
import { rig, sample } from './51'
import { system } from './37'
import { example, type Curve } from '../sources'
export const drive: Field[] = [
  ...rig,
  ['flowSet', 'Flow target|목표 유량', 'L/s', 14, 0.1, 1000],
  ['rpmMin', 'Min speed|최저 속도', '%', 45, 10, 149],
  ['rpmMax', 'Max speed|최고 속도', '%', 110, 11, 150],
]
export function matchSpeed(p: Values, c: Curve, q: number, n: number) {
  ensure(p.rpmMin < p.rpmMax, 'Check speed limits|최저 속도는 최고 속도보다 작아야 합니다')
  const x = q / n,
    lo = Math.max(p.rpmMin / 100, x / c[c.length - 1][0]),
    hi = Math.min(p.rpmMax / 100, x / c[0][0]),
    h = system(p, q)
  const at = (s: number) => {
    const d = sample(c, x, s, p.rho)
    return { head: d.head, margin: d.head - h, kw: n * d.kw, s, n }
  }
  if (lo > hi || at(lo).margin > 1e-8 || at(hi).margin < -1e-8) return
  let a = lo,
    b = hi
  for (let i = 0; i < 55; i++) {
    const mid = (a + b) / 2
    if (at(mid).margin < 0) a = mid
    else b = mid
  }
  const d = at((a + b) / 2)
  ensure(Math.abs(d.margin) < 1e-6, 'Speed residual|회전수 계산 잔차 초과')
  return { d, lo, hi, at }
}
export default {
  id: 54,
  name: 'Speed matching|목표 유량 제어',
  note: 'Fixed target flow. Only zero head margin is a steady operating point.|지정한 유량에서 양정 차가 0일 때만 정상 운전점입니다.',
  fields: drive,
  solve(p, { curve: c = example }) {
    const m = matchSpeed(p, c, p.flowSet, 1)
    ensure(
      m,
      'Target outside measured speed envelope|허용 속도와 시험곡선 안에서 목표 유량을 달성할 수 없습니다',
    )
    const { d, lo, hi, at } = m
    ensure(hi > lo, 'Only one speed in range|시험 범위 내 속도가 한 점뿐입니다')
    return {
      metrics: [
        ['Speed|속도', d.s * 100, '%'],
        ['Head|양정', d.head, 'm'],
        ['Power|전력', d.kw, 'kW'],
        ['Upper reserve|상한 여유', p.rpmMax - d.s * 100, '%p'],
      ],
      columns: [
        ['Speed|속도', '%'],
        ['Head margin|양정 차', 'm'],
        ['Head|양정', 'm'],
        ['Power at target|목표 유량 전력', 'kW'],
      ],
      rows: grid(100, (u) => {
        const a = at(lo + (hi - lo) * u)
        return [100 * a.s, a.margin, a.head, a.kw]
      }),
    }
  },
} satisfies Study
