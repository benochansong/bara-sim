import { type Study, type Field, ensure } from '../model'
import { timeline, scales } from './76'
import { peakFields } from './65'
export const target = peakFields.at(-1)!
export const period: Field = ['windowMin', 'Averaging interval|평균 구간', 'min', 15, 5, 360]
export function rolling(x: number[], minutes: number) {
  ensure(minutes % 5 === 0, 'Use a multiple of five minutes|5분의 배수를 사용하세요')
  const width = minutes / 5
  let total = 0
  return x
    .map((v, i) => {
      total += v - (x[i - width] ?? 0)
      return total / width
    })
    .slice(width - 1)
}
export default {
  id: 77,
  name: 'Rolling demand|이동평균 수전 피크',
  fields: [...scales, target, period],
  note: 'Overlapping complete windows every five minutes. Exports do not offset imports.|5분 간격의 완전한 이동 구간만 셉니다. 판매량으로 구매량을 차감하지 않습니다.',
  solve(p, s) {
    const a = timeline(p, s).map((h) => Math.max(0, h.base - h.pv)),
      r = rolling(a, p.windowMin),
      max = Math.max(...r)
    return {
      pair: [1, 2],
      metrics: [
        ['5 min peak|5분 피크', Math.max(...a), 'kW'],
        ['Rolling peak|이동 피크', max, 'kW'],
        ['First peak end|첫 피크 종료', r.indexOf(max) * 5 + p.windowMin, 'min'],
        ['Over target|초과 구간', r.filter((x) => x > p.targetKW + 1e-8).length, '1'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Average|구간 평균', 'kW'],
        ['Import|구매', 'kW'],
        ['Excess|초과', 'kW'],
      ],
      rows: r.map((x, i) => [
        p.windowMin + i * 5,
        x,
        a[i + p.windowMin / 5 - 1],
        Math.max(0, x - p.targetKW),
      ]),
    }
  },
} satisfies Study
