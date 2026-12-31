import { type Study, type Values, type Field, ensure } from '../model'
import { sum } from './61'
import { type Profile, profileDay } from './63'
import { bounds, battery, busColumns, busRow } from './64'
import { peakRequest } from './65'
import { outageFields, windowCheck } from './66'
export const reserveFields: Field[] = [
  ...outageFields,
  ['priorityPct', 'Priority share|우선 수요 비율', '%', 50, 0, 100],
  ['holdPct', 'Hold usable storage|가용량 보존율', '%', 55, 0, 100],
]
export function protectedDay(p: Values, day: Profile) {
  windowCheck(p)
  const { min, max, start, ed } = bounds(p),
    hold = min + ((max - min) * p.holdPct) / 100
  let e = start
  return day.map((h) => {
    const offline = h.t >= p.blackoutAt && h.t < p.blackoutAt + p.blackoutH,
      net = h.load - h.pv
    const prior = (h.load * p.priorityPct) / 100
    const request = offline ? net : Math.min(peakRequest(p, net), Math.max(0, e - hold) * ed)
    const row = battery(p, h, e, request, offline)
    e = row.next
    const gap = Math.max(0, prior - (h.load - row.shed)),
      other = Math.max(0, row.shed - gap)
    ensure(Math.abs(row.shed - gap - other) < 1e-7, 'Priority imbalance|우선 수요 배분 오류')
    return { ...row, prior, gap, other }
  })
}
export type Protected = ReturnType<typeof protectedDay>
export const shortage = (a: Protected) => sum(a.map((h) => h.gap))
export const protectedColumns: [string, string][] = [
  ...busColumns,
  ['Outage|정전', '1'],
  ['Priority|우선 수요', 'kW'],
  ['Priority gap|우선 미공급', 'kW'],
  ['Other gap|일반 미공급', 'kW'],
]
export const protectedRow = (h: Protected[number]) => [...busRow(h), +h.offline, h.prior, h.gap, h.other]
export default {
  id: 67,
  name: 'Priority loads|우선 부하 공급',
  note: 'Hold limits grid-connected discharge only. Priority is allocated hourly. No look-ahead or forced grid charging.|보존율은 계통 연결 중 방전만 제한합니다. 시간별 우선 공급이며 미래 예측과 강제 충전은 제외합니다.',
  fields: reserveFields,
  solve(p, data) {
    const a = protectedDay(p, profileDay(p, data))
    return {
      bus: a,
      metrics: [
        ['Priority gap|우선 미공급', shortage(a), 'kWh'],
        ['Other gap|일반 미공급', sum(a.map((h) => h.other)), 'kWh'],
        ['Outage entry|정전 시작 저장량', a[p.blackoutAt].stored, 'kWh'],
        ['Grid bill|순요금', sum(a.map((h) => h.fee)), 'KRW'],
      ],
      columns: protectedColumns,
      rows: a.map(protectedRow),
    }
  },
} satisfies Study
