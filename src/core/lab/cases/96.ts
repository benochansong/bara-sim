import { type Study, type Values, type Result } from '../model'
import type { Sources } from '../sources'
import { preparedFields, prepared } from './84'
import { totals, type Frames } from './83'
export function refine(p: Values, s: Sources, coarse: Frames) {
  const fine = prepared(p, s, 5),
    medium = prepared(p, s, 2)
  const rows = coarse.map((a, i) => {
    const b = medium[i * 2 + 1],
      c = fine[i * 5 + 4]
    return [
      a.end,
      a.b.e,
      c.b.e,
      b.b.e,
      a.hot.next - c.hot.next,
      a.tank.next - c.tank.next,
      Math.abs(a.b.e - c.b.e),
    ]
  })
  const summary: NonNullable<Result['summary']> = {
    columns: [
      ['Step|시간 간격', 'min'],
      ['Bill|순요금', 'KRW'],
      ['Power gap|전기 부족', 'kWh'],
      ['Heat gap|열 부족', 'kWh'],
      ['Water gap|물 부족', 'm³'],
    ],
    rows: [coarse, medium, fine].map((a) => {
      const t = totals(a)
      return [a[0].dt * 60, t.bill, t.unserved, t.heat, t.water]
    }),
  }
  const max = (i: number) => Math.max(...rows.map((r) => Math.abs(r[i])))
  return {
    rows,
    summary,
    battery: max(6),
    heat: max(4),
    water: max(5),
    bill: Math.abs(summary.rows[0][1] - summary.rows[2][1]),
  }
}
export default {
  id: 96,
  name: 'Time step study|계산 간격 검토',
  fields: preparedFields,
  note: 'Fixed five-minute input means. Control and balances recomputed within each interval. Differences compare 5 min with 1 min, not measurements.|5분 평균 입력은 고정하고 제어와 수지를 세분합니다. 차이는 5분과 1분 계산의 차이입니다. 실측 정확도를 뜻하지 않습니다.',
  solve(p, s) {
    const a = refine(p, s, prepared(p, s))
    return {
      rows: a.rows,
      summary: a.summary,
      pair: [1, 2],
      metrics: [
        ['Max storage Δ|최대 전기 차', a.battery, 'kWh'],
        ['Max heat Δ|최대 열 차', a.heat, 'kWh'],
        ['Max volume Δ|최대 물 차', a.water, 'm³'],
        ['Absolute bill Δ|요금 절대차', a.bill, 'KRW'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['5 min|5분', 'kWh'],
        ['1 min|1분', 'kWh'],
        ['2.5 min|2.5분', 'kWh'],
        ['Heat Δ|축열 차', 'kWh'],
        ['Volume Δ|저수량 차', 'm³'],
        ['Absolute Δ|전기 절대차', 'kWh'],
      ],
    }
  },
} satisfies Study
