import { type Study, type Result } from '../model'
import { plant, totals, type Frames } from './83'
import { prepared, preparedFields } from './84'
export function services(a: Frames) {
  const x = totals(a),
    end = a.at(-1)!
  return [x.unserved, x.heat, x.water, x.bill, x.peak, end.b.e, end.hot.next, end.tank.next]
}
export const measures: Result['columns'] = [
  ['Base gap|기초 부족', 'kWh'],
  ['Heat gap|열 부족', 'kWh'],
  ['Water gap|급수 부족', 'm³'],
  ['Bill|요금', 'KRW'],
  ['Peak|피크', 'kW'],
  ['Battery end|종료 전기', 'kWh'],
  ['Heat end|종료 열', 'kWh'],
  ['Water end|종료 물', 'm³'],
]
export default {
  id: 85,
  name: 'Service comparison|공급 성능 비교',
  fields: preparedFields,
  note: '0 = normal, 1 = prepared. Positive difference means reduced gap or bill. No credit for remaining stores.|0은 기본, 1은 준비 운전입니다. 양의 차이는 부족 또는 요금 감소입니다. 종료 잔량은 별도 비교합니다.',
  solve(p, s) {
    const a = plant(p, s),
      b = prepared(p, s),
      x = services(a),
      y = services(b)
    let old = 0,
      now = 0,
      heat = 0,
      water = 0,
      fee = 0
    return {
      pair: [1, 2],
      summary: {
        columns: [['Prepared|준비', '1'], ...measures],
        rows: [
          [0, ...x],
          [1, ...y],
        ],
      },
      metrics: measures.slice(0, 4).map(([k, u], i) => ['Δ ' + k.replace('|', '|Δ '), x[i] - y[i], u]),
      columns: [
        ['End|종료 시각', 'min'],
        ['Normal gap|기본 기초 부족', 'kWh'],
        ['Prepared gap|준비 기초 부족', 'kWh'],
        ['Heat Δ|열 부족 차', 'kWh'],
        ['Water Δ|물 부족 차', 'm³'],
        ['Bill Δ|요금 차', 'KRW'],
      ],
      rows: a.map((h, i) => {
        const j = b[i]
        old += (h.base - h.served) * h.dt
        now += (j.base - j.served) * j.dt
        heat += h.hot.missing - j.hot.missing
        water += h.tank.missing - j.tank.missing
        fee += h.fee - j.fee
        return [h.end, old, now, heat, water, fee]
      }),
    }
  },
} satisfies Study
