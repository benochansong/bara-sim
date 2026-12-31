import { type Study, ensure, type Values, type Field } from '../model'
import { facility, hour, operate } from './46'
import { policyFields, dispatch, score } from './48'
export const scenarioFields: Field[] = [
  ...policyFields,
  ['loadSpread', 'Load range ±|부하 변동 ±', '%', 20, 0, 80],
  ['hpSpread', 'Capacity range ±|출력 변동 ±', '%', 10, 0, 80],
  ['seed', 'Seed|난수 시드', '1', 2026, 0, 4294967295],
]
export function ensemble(p: Values) {
  const nominal = dispatch(p)
  let seed = p.seed
  ensure(Number.isInteger(seed), 'Use an integer seed|정수 시드를 사용하세요')
  const draw = (width: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return 1 + width * 0.01 * ((2 * seed) / 4294967296 - 1)
  }
  const rows = Array.from({ length: 200 }, (_, i) => {
    const load = draw(p.loadSpread),
      hp = draw(p.hpSpread)
    const site = facility({ ...p, load: p.load * load, extra: p.extra * load, hp: p.hp * hp })
    const before = score(site, operate(site).hours)
    let E = site.initial
    const plan = nominal.after.hours.map(({ t, heat }) => {
      const h = hour(site, t, E, heat)
      E = h.next
      return h
    })
    const after = nominal.scheduled ? score(site, plan) : before
    return [
      i + 1,
      after.score,
      before.score,
      after.unmet,
      load,
      hp,
      after.cost,
      after.score - before.score,
    ]
  })
  const sorted = rows.map((r) => r[1]).sort((a, b) => a - b)
  return {
    nominal,
    rows,
    median: (sorted[99] + sorted[100]) / 2,
    upper: sorted[189],
    frequency: rows.filter((r) => r[3] > 1e-8).length / 2,
    wins: rows.filter((r) => r[7] < -1e-8).length / 2,
  }
}
export const trialColumns: [string, string][] = [
  ['Trial|표본', '1'],
  ['Selected score|선택 평가비용', 'KRW'],
  ['Baseline score|기준 평가비용', 'KRW'],
  ['Heat gap|미공급열', 'kWh'],
  ['Load multiplier|부하 배율', '1'],
  ['Capacity multiplier|출력 배율', '1'],
  ['Bill|전력량 요금', 'KRW'],
  ['Score change|평가비용 차이', 'KRW'],
]
export default {
  id: 49,
  name: 'Scenario uncertainty|운전 불확실성',
  note: '200 hypothetical days · uniform perturbations. Nominal commands are clipped to physical limits. Frequencies describe this sample only.|가상 200일 · 균등분포 변동. 명목 계획을 물리 한도에서 제한합니다. 빈도는 이번 표본의 통계입니다.',
  fields: [...scenarioFields],
  solve(p) {
    const { rows, median, upper, frequency, wins } = ensemble(p)
    return {
      metrics: [
        ['Median score|평가비용 중앙값', median, 'KRW'],
        ['P95 score|95백분위', upper, 'KRW'],
        ['Shortfall cases|미공급 빈도', frequency, '%'],
        ['Lower score|기준보다 개선', wins, '%'],
      ],
      columns: trialColumns,
      rows,
    }
  },
} satisfies Study
