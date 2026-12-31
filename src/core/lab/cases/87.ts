import { type Study, type Field, type Values } from '../model'
import { wearFields } from './79'
import { type Frames, totals } from './83'
import { prepared, preparedFields } from './84'
import { thermal } from './81'
export const costFields: Field[] = [
  ...preparedFields,
  wearFields[1],
  ['baseCost', 'Power gap rate|전기 부족 단가', 'KRW/kWh', 3000, 0, 100000],
  ['heatCost', 'Heat gap rate|열 부족 단가', 'KRW/kWh', 1000, 0, 100000],
  ['waterCost', 'Water gap rate|물 부족 단가', 'KRW/m³', 800, 0, 100000],
  ['debitKWh', 'Stored energy debit|저장 에너지 차감', 'KRW/kWh', 100, 0, 10000],
  ['debitWater', 'Water debit|저수량 차감', 'KRW/m³', 40, 0, 10000],
]
export function costs(p: Values, a: Frames) {
  const v = totals(a),
    last = a.at(-1)!
  const debit =
    (Math.max(0, a[0].b.before - last.b.e) + Math.max(0, thermal(p).initial - last.hot.next)) *
      p.debitKWh +
    Math.max(0, (p.waterSize * p.waterStart) / 100 - last.tank.next) * p.debitWater
  const gap = v.unserved * p.baseCost + v.heat * p.heatCost + v.water * p.waterCost,
    wear = v.throughput * p.wearRate
  return { ...v, debit, gap, wear, score: v.bill + debit + gap + wear }
}
export default {
  id: 87,
  name: 'Operating cost|운전 비용 분해',
  fields: costFields,
  note: 'Hypothetical rates. Storage deficits at the final interval use a common price per kWh for heat and electricity.|가상 비용입니다. 마지막 구간에 열과 전기에 동일 kWh 단가로 저장량 감소 비용을 더합니다.',
  solve(p, s) {
    const a = prepared(p, s),
      v = costs(p, a)
    let total = 0
    return {
      metrics: [
        ['Net bill|순요금', v.bill, 'KRW'],
        ['Shortfall cost|부족 비용', v.gap, 'KRW'],
        ['Wear + debit|사용·재고 비용', v.wear + v.debit, 'KRW'],
        ['Score|평가비용', v.score, 'KRW'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Cumulative|누적', 'KRW'],
        ['Bill|요금', 'KRW'],
        ['Power|전기 부족', 'KRW'],
        ['Heat|열 부족', 'KRW'],
        ['Water|물 부족', 'KRW'],
        ['Use|사용', 'KRW'],
        ['Debit|재고 감소', 'KRW'],
      ],
      rows: a.map((h, i) => {
        const parts = [
          h.fee,
          (h.base - h.served) * h.dt * p.baseCost,
          h.hot.missing * p.heatCost,
          h.tank.missing * p.waterCost,
          Math.abs(h.b.e - h.b.before) * p.wearRate,
          i === a.length - 1 ? v.debit : 0,
        ]
        total += parts.reduce((a, b) => a + b)
        return [h.end, total, ...parts]
      }),
    }
  },
} satisfies Study
