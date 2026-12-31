import { type Study, type Field, type Values, ensure } from '../model'
import type { Sources } from '../sources'
import { coupled, plant, type Strategy, resultFor } from './83'
export const preparedFields: Field[] = [
  ...coupled,
  ['leadMin', 'Preparation time|준비 시간', 'min', 120, 0, 1440],
  ['prepPct', 'Reserve target|예비 목표', '%', 95, 0, 100],
]
export function strategy(p: Values): Strategy {
  ensure(p.leadMin % 5 === 0, 'Use a whole 5 min interval|준비 시간은 5분 단위입니다')
  return (time) => {
    const hold = p.eventLength > 0 && time >= p.eventStart - p.leadMin && time < p.eventStart
    return {
      hold,
      heat: hold ? Math.max(p.heatSet, p.prepPct) : p.heatSet,
      water: hold ? Math.max(p.waterSet, p.prepPct) : p.waterSet,
    }
  }
}
export function prepared(p: Values, s: Sources, sub = 1) {
  return plant(p, s, strategy(p), undefined, sub)
}
export default {
  id: 84,
  name: 'Advance preparation|정전 사전 준비',
  fields: preparedFields,
  note: 'Known outage time. Preparation raises both targets and avoids optional discharge. No grid charging. Limited to available history.|정전 시각을 안다고 가정합니다. 저장 목표를 높이고 선택 방전을 억제합니다. 계통 충전은 없으며 자료 시작 전에는 준비하지 않습니다.',
  solve(p, s) {
    const policy = strategy(p),
      a = plant(p, s, policy),
      r = resultFor(a)
    r.columns.push(['Preparation|준비', '1'], ['Outage|정전', '1'])
    r.rows.forEach((row, i) => row.push(+policy(a[i].end - 5).hold, +a[i].offline))
    return r
  },
} satisfies Study
