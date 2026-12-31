import { type Study, type Field, type Values, ensure } from '../model'
import { profileDay, exchange, gridFields, type Profile } from './63'
import { sum } from './61'
export const batteryFields: Field[] = [
  ...gridFields,
  ['packKWh', 'Battery capacity|저장 용량', 'kWh', 100, 0, 5000],
  ['packKW', 'AC power limit|충방전 한도', 'kW', 24, 0, 1000],
  ['socStart', 'Initial SOC|초기 충전율', '%', 50, 0, 100],
  ['socFloor', 'Minimum SOC|충전 하한', '%', 10, 0, 100],
  ['socCeil', 'Maximum SOC|충전 상한', '%', 95, 0, 100],
  ['chargeEff', 'Charge efficiency|충전 효율', '%', 95, 10, 100],
  ['disEff', 'Discharge efficiency|방전 효율', '%', 94, 10, 100],
]
export function bounds(p: Values) {
  ensure(
    p.socFloor <= p.socStart && p.socStart <= p.socCeil && p.socFloor < p.socCeil,
    'Check initial SOC and limits|초기 충전율 및 상하한을 확인하세요',
  )
  return {
    min: (p.socFloor * p.packKWh) / 100,
    max: (p.socCeil * p.packKWh) / 100,
    start: (p.socStart * p.packKWh) / 100,
    ec: p.chargeEff / 100,
    ed: p.disEff / 100,
  }
}
export function battery(
  p: Values,
  h: Profile[number],
  stored: number,
  request: number,
  offline = false,
) {
  const { min, max, ec, ed } = bounds(p)
  const charge = Math.max(0, Math.min(-request, p.packKW, (max - stored) / ec))
  const discharge = Math.max(0, Math.min(request, p.packKW, (stored - min) * ed))
  const next = stored + charge * ec - discharge / ed,
    loss = charge * (1 - ec) + discharge * (1 / ed - 1)
  ensure(
    next >= min - 1e-7 &&
      next <= max + 1e-7 &&
      Math.abs(stored + charge - discharge - next - loss) < 1e-7,
    'Storage imbalance|저장량 수지 오류',
  )
  return { ...exchange(p, h, charge, discharge, offline), stored, next, loss }
}
export type Bus = ReturnType<typeof battery>
export function selfUse(p: Values, day: Profile) {
  let e = bounds(p).start
  return day.map((h) => {
    const row = battery(p, h, e, h.load - h.pv)
    e = row.next
    return row
  })
}
export const busColumns: [string, string][] = [
  ['Hour end|종료 시각', 'h'],
  ['Stored|저장량', 'kWh'],
  ['Charge|충전', 'kW'],
  ['Discharge|방전', 'kW'],
  ['Loss|손실', 'kWh'],
  ['Import|구매', 'kW'],
  ['Export|판매', 'kW'],
  ['Curtailment|제한', 'kW'],
  ['Demand|수요', 'kW'],
  ['Solar|태양광', 'kW'],
  ['Bill|순요금', 'KRW'],
]
export const busRow = (h: Bus) => [
  h.t + 1,
  h.next,
  h.charge,
  h.discharge,
  h.loss,
  h.buy,
  h.sell,
  h.curtail,
  h.load,
  h.pv,
  h.fee,
]
export default {
  id: 64,
  name: 'Battery storage|배터리 저장',
  note: 'PV surplus charging, demand-first discharge. One-hour intervals. Initial energy is available and not billed.|태양광 잉여분 충전과 부하 우선 방전. 1시간 간격이며 초기 저장 에너지 비용은 제외합니다.',
  fields: batteryFields,
  solve(p, data) {
    const a = selfUse(p, profileDay(p, data))
    return {
      metrics: [
        ['Imported|구매량', sum(a.map((h) => h.buy)), 'kWh'],
        ['Final storage|종료 저장량', a.at(-1)!.next, 'kWh'],
        ['Storage change|저장량 변화', a.at(-1)!.next - a[0].stored, 'kWh'],
        ['Conversion loss|변환 손실', sum(a.map((h) => h.loss)), 'kWh'],
      ],
      columns: busColumns,
      rows: a.map(busRow),
    }
  },
} satisfies Study
