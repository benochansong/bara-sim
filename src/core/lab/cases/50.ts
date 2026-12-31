import { type Study, ensure } from '../model'
import { ensemble, scenarioFields } from './49'
import { tariff } from './47'
export default {
  id: 50,
  name: 'Plant review|통합 설비 검토',
  note: 'Nominal operation and hypothetical variability. A positive bill difference means less spending, excluding assumed penalties.|명목 운전과 가상 변동 조건입니다. 요금 차이가 양수이면 가정한 벌점을 제외한 요금이 감소했습니다.',
  fields: [
    ...scenarioFields,
    ['shortLimit', 'Hourly unmet target|시간 미공급 목표', 'kWh', 0, 0, 10000],
  ],
  solve(p) {
    const review = ensemble(p),
      { site, before, after } = review.nominal
    let delta = 0,
      prior = site.initial
    const rows = after.hours.map((h, i) => {
      const b = before.hours[i]
      delta += (b.kw - h.kw) * tariff(p, i)
      const residual = prior + h.heat - h.loss - h.delivered - h.next
      prior = h.next
      ensure(Math.abs(residual) < 1e-7, 'Balance failed|시간별 에너지 수지 오류')
      return [
        i + 1,
        h.delivered,
        h.demand,
        h.unmet,
        h.kw,
        b.kw,
        delta,
        residual,
        h.next,
        +(h.unmet > p.shortLimit + 1e-8),
      ]
    })
    return {
      review,
      metrics: [
        ['Operating flow|운전 유량', site.flow, 'L/s'],
        ['Usable storage|가용 축열량', site.size, 'kWh'],
        ['Nominal bill Δ|기준 요금 − 계획', delta, 'KRW'],
        ['Hours over target|목표 초과 시간', rows.filter((r) => r[9]).length, 'h'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Delivery|공급열', 'kW'],
        ['Demand|부하', 'kW'],
        ['Unmet|미공급', 'kW'],
        ['Planned power|선택 전력', 'kW'],
        ['Baseline power|기준 전력', 'kW'],
        ['Cumulative bill difference|누적 요금 차', 'KRW'],
        ['Residual|잔차', 'kWh'],
        ['Storage|저장량', 'kWh'],
        ['Over target|목표 초과', '1'],
      ],
      rows,
    }
  },
} satisfies Study
