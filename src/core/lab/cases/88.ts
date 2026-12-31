import { type Study, type Values, type Field } from '../model'
import type { Sources } from '../sources'
import { prepared } from './84'
import { costs, costFields } from './87'
export const stressFields: Field[] = [
  ...costFields,
  ['stressBase', 'Extra demand|추가 수요', '%', 20, 0, 100],
  ['stressPV', 'Solar reduction|태양광 감소', '%', 30, 0, 100],
]
export function scenarios(p: Values, s: Sources) {
  return [0, 1, 2, 3].map((id) => {
    const x = 1 + (id & 1 ? p.stressBase / 100 : 0),
      y = 1 - (id & 2 ? p.stressPV / 100 : 0)
    const a = prepared({ ...p, baseScale: p.baseScale * x, sunScale: p.sunScale * y }, s)
    return { ...costs(p, a), x, y, id }
  })
}
export default {
  id: 88,
  name: 'Stress cases|부하·발전 변동 시험',
  fields: stressFields,
  note: '0 nominal · 1 higher base · 2 lower PV · 3 both. Multipliers apply after scaling. No probabilities assigned.|0 기본 · 1 기초 부하 증가 · 2 발전 감소 · 3 동시. 기존 배율에 추가 적용합니다. 확률은 부여하지 않습니다.',
  solve(p, s) {
    const a = scenarios(p, s),
      worst = a.reduce((x, y) => (x.score >= y.score ? x : y))
    return {
      metrics: [
        ['Nominal score|기본 평가비용', a[0].score, 'KRW'],
        ['Worst score|최대 평가비용', worst.score, 'KRW'],
        ['Increase|증가', worst.score - a[0].score, 'KRW'],
        ['Worst case|최대 조건', worst.id, '1'],
      ],
      columns: [
        ['Case|조건', '1'],
        ['Score|평가비용', 'KRW'],
        ['Bill|순요금', 'KRW'],
        ['Power gap|전기 부족', 'kWh'],
        ['Heat gap|열 부족', 'kWh'],
        ['Water gap|물 부족', 'm³'],
        ['Load scale|부하 배율', '1'],
        ['PV scale|발전 배율', '1'],
      ],
      rows: a.map((h) => [h.id, h.score, h.bill, h.unserved, h.heat, h.water, h.x, h.y]),
    }
  },
} satisfies Study
