import { type Study, type Result } from '../model'
import { type Frames } from './83'
import { prepared, preparedFields } from './84'
export const flags = (x: Frames[number]) => [
  x.base - x.served > 1e-7,
  x.hot.missing > 1e-7,
  x.tank.missing > 1e-7,
]
export function episodes(a: Frames) {
  const spans: number[][] = []
  let active = false,
    together = 0,
    minutes = 0
  const rows = a.map((x) => {
    const [power, heat, water] = flags(x),
      n = +power + +heat + +water
    if (n) {
      if (!active) spans.push([x.end - 5, 0, 0, 0, 0, 0])
      const e = spans.at(-1)!
      e[1] = x.end
      e[2] += 5
      e[3] += (x.base - x.served) * x.dt
      e[4] += x.hot.missing
      e[5] += x.tank.missing
      minutes += 5
      if (n >= 2) together += 5
    }
    active = !!n
    return [x.end, n, +power, +heat, +water, +x.offline]
  })
  return { rows, spans, together, minutes }
}
export const eventColumns: Result['columns'] = [
  ['Start|시작', 'min'],
  ['End|종료', 'min'],
  ['Duration|지속', 'min'],
  ['Power gap|전기 부족', 'kWh'],
  ['Heat gap|열 부족', 'kWh'],
  ['Water gap|물 부족', 'm³'],
]
export default {
  id: 86,
  name: 'Service events|공급 중단 구간',
  fields: preparedFields,
  note: 'Adjacent shortfalls form one event even if the affected service changes. 1 indicates a shortfall or outage.|연속 부족은 서비스가 달라져도 한 구간입니다. 1은 부족 또는 정전을 뜻합니다.',
  solve(p, s) {
    const { rows, spans, together, minutes } = episodes(prepared(p, s))
    return {
      summary: spans.length ? { columns: eventColumns, rows: spans } : undefined,
      metrics: [
        ['Events|중단 구간', spans.length, '1'],
        ['Affected|부족 시간', minutes, 'min'],
        ['Longest|최장 지속', Math.max(0, ...spans.map((r) => r[2])), 'min'],
        ['Concurrent|동시 부족', together, 'min'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Affected services|부족 항목 수', '1'],
        ['Power|전기', '1'],
        ['Heat|열', '1'],
        ['Water|물', '1'],
        ['Outage|정전', '1'],
      ],
      rows,
    }
  },
} satisfies Study
