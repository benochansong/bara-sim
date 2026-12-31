import { type Study, type Values, type Field, ensure } from '../model'
import type { Sources } from '../sources'
import { tariff } from './47'
import { demand, siteFields, sum } from './61'
import { solar, solarFields } from './62'
export const gridFields: Field[] = [
  ...siteFields,
  ...solarFields,
  ['saleCap', 'Export limit|판매 한도', 'kW', 10, 0, 5000],
  ['salePrice', 'Export rate|판매 단가', 'KRW/kWh', 60, 0, 10000],
]
export function profileDay(p: Values, data: Sources) {
  return demand(p, data).map((h) => ({ ...h, pv: solar(p, h.t).ac, price: tariff(p, h.t) }))
}
export type Profile = ReturnType<typeof profileDay>
export function exchange(p: Values, h: Profile[number], charge = 0, discharge = 0, offline = false) {
  const net = h.load + charge - h.pv - discharge
  const buy = offline ? 0 : Math.max(0, net),
    sell = offline ? 0 : Math.min(p.saleCap, Math.max(0, -net))
  const shed = offline ? Math.max(0, net) : 0,
    curtail = Math.max(0, -net - sell)
  const residual = h.pv + buy + discharge + shed - h.load - sell - charge - curtail
  ensure(Math.abs(residual) < 1e-7, 'Bus imbalance|전력수지 오류')
  return {
    ...h,
    buy,
    sell,
    shed,
    curtail,
    residual,
    fee: buy * h.price - sell * p.salePrice,
    charge,
    discharge,
    offline,
  }
}
export default {
  id: 63,
  name: 'Grid exchange|전력 구매와 판매',
  note: 'Local PV first. Surplus above export limit is curtailed. Assumed energy rates only.|태양광 우선 공급, 판매 한도 초과분은 출력 제한합니다. 가상 전력량 단가만 사용합니다.',
  fields: gridFields,
  solve(p, data) {
    const a = profileDay(p, data).map((h) => exchange(p, h))
    return {
      pair: [1, 2],
      metrics: [
        ['Imported|구매량', sum(a.map((h) => h.buy)), 'kWh'],
        ['Exported|판매량', sum(a.map((h) => h.sell)), 'kWh'],
        ['Curtailed|출력 제한', sum(a.map((h) => h.curtail)), 'kWh'],
        ['Net bill|순요금', sum(a.map((h) => h.fee)), 'KRW'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Demand|수요', 'kW'],
        ['Solar|태양광', 'kW'],
        ['Import|구매', 'kW'],
        ['Export|판매', 'kW'],
        ['Curtailment|제한', 'kW'],
        ['Bill|순요금', 'KRW'],
        ['Residual|수지 잔차', 'kW'],
      ],
      rows: a.map((h) => [h.t + 1, h.load, h.pv, h.buy, h.sell, h.curtail, h.fee, h.residual]),
    }
  },
} satisfies Study
