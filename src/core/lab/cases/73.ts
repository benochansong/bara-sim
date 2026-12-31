import { type Study, type Field, type Values } from '../model'
import { compareDay, compareFields } from './71'
export const limits: Field[] = [
  ['tolKW', 'Absolute tolerance|절대 허용치', 'kW', 2, 0, 5000],
  ['tolPct', 'Relative tolerance|상대 허용치', '%', 5, 0, 100],
]
export function screen(p: Values, day: ReturnType<typeof compareDay>) {
  let longest = 0,
    span = 0
  const events = day.map((h) => {
    const limit = (x: number) => p.tolKW + (x * p.tolPct) / 100
    const loadFlag = Math.abs(h.diff) > limit(h.actual) + 1e-8,
      pvFlag = Math.abs(h.pvDiff) > limit(h.pvActual) + 1e-8
    const flag = loadFlag || pvFlag
    span = flag ? span + 1 : 0
    longest = Math.max(span, longest)
    return { ...h, loadFlag, pvFlag, flag, span, net: h.diff - h.pvDiff }
  })
  return { events, longest, count: events.filter((h) => h.flag).length }
}
export default {
  id: 73,
  name: 'Residual review|잔차 구간 검토',
  note: 'Flag 1 when absolute error exceeds fixed tolerance plus percentage of the record. Review flags do not identify equipment faults.|오차 절댓값이 절대 허용치와 기록값 비례 허용치의 합을 초과하면 1입니다. 표시만으로 고장을 판정할 수 없습니다.',
  fields: [...compareFields, ...limits],
  solve(p, data) {
    const { events, longest, count } = screen(p, compareDay(p, data))
    return {
      metrics: [
        ['Load flags|수요 초과', events.filter((h) => h.loadFlag).length, 'h'],
        ['PV flags|발전 초과', events.filter((h) => h.pvFlag).length, 'h'],
        ['Either|전체 초과', count, 'h'],
        ['Longest run|최장 연속', longest, 'h'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Net error|순수요 오차', 'kW'],
        ['Demand error|수요 오차', 'kW'],
        ['PV error|발전 오차', 'kW'],
        ['Demand flag|수요 표시', '1'],
        ['PV flag|발전 표시', '1'],
        ['Consecutive|연속 초과', 'h'],
      ],
      rows: events.map((h) => [h.t + 1, h.net, h.diff, h.pvDiff, +h.loadFlag, +h.pvFlag, h.span]),
    }
  },
} satisfies Study
