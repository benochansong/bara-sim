import { type Study } from '../model'
import { stressFields } from './88'
import { alternatives } from './89'
export const dominates = (a: number[], b: number[]) =>
  a[0] <= b[0] && a[1] <= b[1] && (a[0] < b[0] || a[1] < b[1])
export default {
  id: 90,
  name: 'Trade-offs|운전안 선택',
  fields: stressFields,
  note: '0 = current. Frontier compares nominal bill with worst gap penalties only. Total score also includes storage debit and wear.|0은 현재안입니다. 기본 순요금과 최대 부족 비용만으로 비지배 여부를 비교합니다. 총점에는 재고 감소와 사용 비용도 들어갑니다.',
  solve(p, s) {
    const plans = alternatives(p, s),
      points = plans.map((x) => [x.trials[0].bill, Math.max(...x.trials.map((t) => t.gap))])
    const rows = plans.map(({ id, values, worst, regret }) => [
      id,
      ...points[id],
      +!points.some((x) => dominates(x, points[id])),
      values.leadMin,
      values.waterFirst,
      worst,
      regret,
    ])
    return {
      metrics: [
        ['Candidates|후보', rows.length, '1'],
        ['Frontier|비지배', rows.filter((r) => r[3]).length, '1'],
        ['Lowest bill|최저 요금', Math.min(...rows.map((r) => r[1])), 'KRW'],
        ['Lowest worst gap cost|최소 최대 부족 비용', Math.min(...rows.map((r) => r[2])), 'KRW'],
      ],
      columns: [
        ['Plan|운전안', '1'],
        ['Bill|기본 요금', 'KRW'],
        ['Worst gap cost|최대 부족 비용', 'KRW'],
        ['Frontier|비지배', '1'],
        ['Lead|준비 시간', 'min'],
        ['Water first|급수 우선', '1'],
        ['Worst score|최대 총점', 'KRW'],
        ['Max regret|최대 차이', 'KRW'],
      ],
      rows,
    }
  },
} satisfies Study
