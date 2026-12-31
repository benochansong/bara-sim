import { type Study, type Values, ensure } from '../model'
import { sum } from './61'
import { type Profile, profileDay } from './63'
import { reserveFields, protectedDay, shortage } from './67'
export const sweepFields = reserveFields.filter((f) => f[0] !== 'blackoutAt')
export function sweep(p: Values, day: Profile) {
  ensure(
    Number.isInteger(p.blackoutH) && p.blackoutH <= 23,
    'Sweep needs 1–23 whole hours. For 24 hours use 67.|1~23시간의 정수를 사용하세요. 전일 정전은 67번을 이용하세요.',
  )
  const points = Array.from({ length: 25 - p.blackoutH }, (_, start) => {
    const a = protectedDay({ ...p, blackoutAt: start }, day)
    return {
      start,
      gap: shortage(a),
      other: sum(a.map((h) => h.other)),
      stored: a[start].stored,
      bill: sum(a.map((h) => h.fee)),
    }
  })
  return {
    points,
    worst: points.reduce((a, b) => (a.gap >= b.gap ? a : b)),
    clear: points.filter((h) => h.gap < 1e-8).length,
  }
}
export default {
  id: 68,
  name: 'Outage sweep|정전 시작 시각별 분석',
  note: 'All windows within one day, same initial battery state. Counts are scenarios only. Ties select the earliest start.|같은 초기 저장량에서 하루 안의 모든 구간을 평가합니다. 동률이면 첫 시각을 선택하며 발생 확률은 산출하지 않습니다.',
  fields: sweepFields,
  solve(p, data) {
    const { points, worst, clear } = sweep(p, profileDay(p, data))
    return {
      metrics: [
        ['Worst start|최악 시작', worst.start, 'h'],
        ['Priority gap|최대 우선 미공급', worst.gap, 'kWh'],
        ['Fully served priority|우선 충족 구간', clear, '1'],
        ['Tested|검사 구간', points.length, '1'],
      ],
      transfer: {
        id: 67,
        values: { blackoutAt: worst.start },
        label: 'Inspect worst window|최악 구간 검토',
      },
      columns: [
        ['Start|시작', 'h'],
        ['Priority gap|우선 미공급', 'kWh'],
        ['Other gap|일반 미공급', 'kWh'],
        ['Entry energy|초기 저장량', 'kWh'],
        ['Bill|순요금', 'KRW'],
      ],
      rows: points.map((h) => [h.start, h.gap, h.other, h.stored, h.bill]),
    }
  },
} satisfies Study
