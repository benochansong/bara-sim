import { type Study, type Values } from '../model'
import type { Sources } from '../sources'
import { stressFields, scenarios } from './88'
export function alternatives(p: Values, s: Sources) {
  const plans = [...new Set([p.leadMin, 0, 60, 180])].flatMap((leadMin) =>
    [p.waterFirst, 1 - p.waterFirst].map((waterFirst) => {
      const values = { leadMin, waterFirst }
      const trials = scenarios({ ...p, ...values }, s)
      return { values, trials, nominal: trials[0].score, worst: Math.max(...trials.map((x) => x.score)) }
    }),
  )
  const best = plans[0].trials.map((_, i) => Math.min(...plans.map((x) => x.trials[i].score)))
  return plans.map((x, id) => {
    const diff = x.trials.map((h, i) => h.score - best[i])
    return { ...x, id, diff, regret: Math.max(...diff) }
  })
}
export default {
  id: 89,
  name: 'Minimax regret|최대 비용 차이 최소화',
  fields: stressFields,
  note: 'Plan 0 is current. For each case subtract the lowest candidate score, then minimize the largest difference. Ties favor lower nominal cost.|0은 현재안입니다. 각 조건의 최소 평가비용과 차이를 구해 최대 차이를 최소화합니다. 동률은 기본 비용이 낮은 순입니다.',
  solve(p, s) {
    const a = alternatives(p, s)
    const pick = [...a].sort((x, y) => x.regret - y.regret || x.nominal - y.nominal)[0]
    return {
      transfer: { id: 88, label: 'Review selected plan|선택안 확인', values: pick.values },
      metrics: [
        ['Plan|선택안', pick.id, '1'],
        ['Max regret|최대 차이', pick.regret, 'KRW'],
        ['Lead|준비 시간', pick.values.leadMin, 'min'],
        ['Water first|급수 우선', pick.values.waterFirst, '1'],
      ],
      columns: [
        ['Plan|운전안', '1'],
        ['Max difference|최대 차이', 'KRW'],
        ['Nominal Δ|기본 차이', 'KRW'],
        ['Load Δ|수요 차이', 'KRW'],
        ['PV Δ|발전 차이', 'KRW'],
        ['Both Δ|동시 차이', 'KRW'],
        ['Lead|준비', 'min'],
        ['Water first|급수 우선', '1'],
        ['Worst score|최대 평가비용', 'KRW'],
      ],
      rows: a.map((h) => [h.id, h.regret, ...h.diff, h.values.leadMin, h.values.waterFirst, h.worst]),
    }
  },
} satisfies Study
