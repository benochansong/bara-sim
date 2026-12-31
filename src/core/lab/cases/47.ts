import { type Study, type Values, type Field } from '../model'
import { circuit, operate, facility } from './46'
export const tariffs: Field[] = [
  ...circuit,
  ['night', 'Night tariff|야간 단가', 'KRW/kWh', 80, 0, 10000],
  ['normal', 'Base tariff|기본 단가', 'KRW/kWh', 140, 0, 10000],
  ['peakTariff', 'Peak tariff|피크 단가', 'KRW/kWh', 260, 0, 10000],
  ['carbon', 'Carbon factor|배출계수', 'kg/kWh', 0.4, 0, 10],
]
export const tariff = (p: Values, t: number) =>
  t < 6 || t >= 22 ? p.night : t >= 16 && t < 21 ? p.peakTariff : p.normal
export function account(p: Values, hours: { t: number; kw: number }[]) {
  let cost = 0,
    emissions = 0,
    peak = 0
  const rows = hours.map(({ t, kw }) => {
    const price = tariff(p, t),
      fee = kw * price,
      carbon = kw * p.carbon
    cost += fee
    emissions += carbon
    peak = Math.max(peak, kw)
    return [t + 1, fee, cost, price, kw, carbon, emissions]
  })
  return { cost, emissions, peak, rows }
}
export default {
  id: 47,
  name: 'Time tariffs|시간대별 요금과 배출량',
  note: 'Assumed prices · night 22–06, peak 16–21. Energy only.|가정 단가 · 야간 22~06시, 피크 16~21시. 전력량 요금만 포함합니다.',
  fields: [...tariffs],
  solve(p) {
    const d = operate(facility(p)),
      bill = account(p, d.hours)
    return {
      metrics: [
        ['Daily cost|하루 비용', bill.cost, 'KRW'],
        ['Vs flat base|기본단가 대비', bill.cost - p.normal * d.electricity, 'KRW'],
        ['Emissions|배출량', bill.emissions, 'kgCO₂e'],
        ['Peak hourly mean|최대 시간평균', bill.peak, 'kW'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Energy cost|시간당 비용', 'KRW'],
        ['Cumulative cost|누적 비용', 'KRW'],
        ['Rate|단가', 'KRW/kWh'],
        ['Power|평균 전력', 'kW'],
        ['CO₂e', 'kg'],
        ['Cumulative CO₂e|누적 배출량', 'kg'],
      ],
      rows: bill.rows,
    }
  },
} satisfies Study
