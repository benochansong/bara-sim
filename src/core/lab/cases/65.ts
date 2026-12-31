import { type Study, type Field, type Values } from '../model'
import { profileDay, type Profile } from './63'
import { battery, batteryFields, bounds, busColumns, busRow, type Bus } from './64'
import { sum } from './61'
export const peakFields: Field[] = [
  ...batteryFields,
  ['targetKW', 'Import target|수전 목표', 'kW', 14, 0, 5000],
]
export function peakRequest(p: Values, net: number) {
  return net < 0 ? net : Math.max(0, net - p.targetKW)
}
export function shave(p: Values, day: Profile) {
  let e = bounds(p).start
  return day.map((h) => {
    const row = battery(p, h, e, peakRequest(p, h.load - h.pv))
    e = row.next
    return row
  })
}
export const maxImport = (a: Bus[]) => Math.max(...a.map((h) => h.buy))
export default {
  id: 65,
  name: 'Peak control|수전 피크 제어',
  note: 'Only PV surplus charges the battery. Target exceedance is reported, not suppressed. One-hour means.|잉여 태양광으로만 충전합니다. 수전 목표를 넘은 시간평균도 그대로 표시합니다.',
  fields: peakFields,
  solve(p, data) {
    const a = shave(p, profileDay(p, data)),
      over = a.map((h) => Math.max(0, h.buy - p.targetKW))
    return {
      bus: a,
      metrics: [
        ['Without storage|무저장 피크', Math.max(...a.map((h) => Math.max(0, h.load - h.pv))), 'kW'],
        ['Controlled peak|제어 후 피크', maxImport(a), 'kW'],
        ['Above target|초과 시간', over.filter((x) => x > 1e-8).length, 'h'],
        ['Excess|초과량', sum(over), 'kWh'],
      ],
      columns: [...busColumns, ['Above target|목표 초과', 'kW']],
      rows: a.map((h, i) => [...busRow(h), over[i]]),
    }
  },
} satisfies Study
