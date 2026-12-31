import { type Study, type Field, type Values } from '../model'
import { type Frames } from './83'
import { prepared, preparedFields } from './84'
export const reviewFields: Field[] = [
  ...preparedFields,
  ['allowBase', 'Electricity gap|전기 부족 허용', 'kWh', 1, 0, 1e6],
  ['allowHeat', 'Heat gap|열 부족 허용', 'kWh', 1, 0, 1e6],
  ['allowWater', 'Water gap|급수 부족 허용', 'm³', 0, 0, 1e6],
  ['limitPeak', 'Peak target|피크 기준', 'kW', 40, 0, 1e5],
]
export function assess(p: Values, a: Frames) {
  const criteria = reviewFields.slice(-4)
  const values = [0, 0, 0, 0],
    first = [0, 0, 0, 0]
  const rows = a.map((h) => {
    values[0] += (h.base - h.served) * h.dt
    values[1] += h.hot.missing
    values[2] += h.tank.missing
    values[3] = Math.max(values[3], h.buy)
    criteria.forEach(([key], i) => {
      if (!first[i] && values[i] > p[key] + 1e-7) first[i] = h.end
    })
    return [h.end, ...values, first.filter(Boolean).length]
  })
  const checks = criteria.map(([key, label, unit], i) => ({
    label,
    unit,
    actual: values[i],
    limit: p[key],
    first: first[i],
    pass: !first[i],
  }))
  return { rows, checks }
}
export default {
  id: 98,
  name: 'Service targets|공급 목표 검토',
  fields: reviewFields,
  note: 'User-defined study limits over the full record, not certification. First exceedance uses interval end. Zero means none.|기록 전체에 적용한 사용자 기준입니다. 인증 판정은 하지 않습니다. 첫 초과는 종료 분이며 0은 초과 없음입니다.',
  solve(p, s) {
    const { rows, checks } = assess(p, prepared(p, s))
    return {
      checks,
      rows,
      metrics: [
        ['Met|충족', checks.filter((c) => c.pass).length, '1'],
        ['Exceeded|초과', rows.at(-1)![5], '1'],
        ['First exceedance|최초 초과', rows.find((r) => r[5])?.[0] ?? 0, 'min'],
        ['Peak import|최대 수전', checks[3].actual, 'kW'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Base gap|전기 부족', 'kWh'],
        ['Heat gap|열 부족', 'kWh'],
        ['Water gap|급수 부족', 'm³'],
        ['Peak|최대 수전', 'kW'],
        ['Exceeded|초과 항목', '1'],
      ],
    }
  },
} satisfies Study
