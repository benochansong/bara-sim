import { type Study, type Field, type Values, ensure } from '../model'
import { sum } from './61'
import { profileDay, type Profile } from './63'
import { battery, bounds, busColumns, busRow } from './64'
import { peakFields, peakRequest } from './65'
export const outageFields: Field[] = [
  ...peakFields,
  ['blackoutAt', 'Outage start|정전 시작', 'h', 17, 0, 23],
  ['blackoutH', 'Duration|정전 길이', 'h', 5, 1, 24],
]
export function windowCheck(p: Values) {
  ensure(
    Number.isInteger(p.blackoutAt) && Number.isInteger(p.blackoutH) && p.blackoutAt + p.blackoutH <= 24,
    'Use whole hours within one day|정수 시간으로 하루 안에 설정하세요',
  )
}
export function island(p: Values, day: Profile) {
  windowCheck(p)
  let e = bounds(p).start
  return day.map((h) => {
    const offline = h.t >= p.blackoutAt && h.t < p.blackoutAt + p.blackoutH
    const net = h.load - h.pv,
      row = battery(p, h, e, offline ? net : peakRequest(p, net), offline)
    e = row.next
    return row
  })
}
export default {
  id: 66,
  name: 'Grid outage|정전 시나리오',
  note: 'Ideal island supply during outage. Load stays fixed, no restart dynamics or thermal feedback.|정전 중 독립 공급을 가정합니다. 부하는 고정이며 재기동과 열공급 피드백은 제외합니다.',
  fields: outageFields,
  solve(p, data) {
    const a = island(p, profileDay(p, data)),
      off = a.filter((h) => h.offline)
    return {
      bus: a,
      metrics: [
        ['Unserved energy|미공급량', sum(a.map((h) => h.shed)), 'kWh'],
        ['Shortfall hours|미공급 시간', off.filter((h) => h.shed > 1e-8).length, 'h'],
        ['Before outage|정전 시작 저장량', off[0].stored, 'kWh'],
        ['On restoration|복전 시 저장량', off.at(-1)!.next, 'kWh'],
      ],
      columns: [...busColumns, ['Outage|정전', '1'], ['Unserved|미공급', 'kW']],
      rows: a.map((h) => [...busRow(h), +h.offline, h.shed]),
    }
  },
} satisfies Study
