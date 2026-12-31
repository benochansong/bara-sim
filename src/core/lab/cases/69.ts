import { type Study, type Field, type Values } from '../model'
import { type Profile, profileDay } from './63'
import { sweep, sweepFields } from './68'
export const sizeFields: Field[] = [
  ...sweepFields,
  ['maxSize', 'Search ceiling|탐색 상한', 'kWh', 300, 1, 5000],
  ['allowGap', 'Priority tolerance|허용 우선 미공급', 'kWh', 0, 0, 10000],
]
export function sizes(p: Values, day: Profile) {
  const choices = Array.from({ length: 21 }, (_, i) => (p.maxSize * i) / 20)
  if (p.packKWh <= p.maxSize) choices.push(p.packKWh)
  return Array.from(new Set(choices))
    .sort((a, b) => a - b)
    .map((cap) => {
      const { worst, clear } = sweep({ ...p, packKWh: cap }, day)
      return { cap, gap: worst.gap, start: worst.start, ok: worst.gap <= p.allowGap + 1e-8, clear }
    })
}
export default {
  id: 69,
  name: 'Capacity sweep|저장 용량 후보',
  note: 'Fixed power and initial SOC. First passing grid point within ceiling. No pass means no transfer. Current capacity added if in range.|출력과 초기 충전율은 고정합니다. 상한 안의 기존 용량도 후보에 넣습니다. 통과 후보가 없으면 적용할 수 없습니다.',
  fields: sizeFields,
  solve(p, data) {
    const options = sizes(p, profileDay(p, data)),
      best = options.find((x) => x.ok)
    return {
      metrics: [
        ['Passing sizes|통과 후보', options.filter((x) => x.ok).length, '1'],
        ['Lowest gap|최소 미공급', Math.min(...options.map((x) => x.gap)), 'kWh'],
        ['Grid interval|탐색 간격', p.maxSize / 20, 'kWh'],
        ['Candidates|검토 후보', options.length, '1'],
      ],
      transfer: best
        ? {
            id: 68,
            values: { packKWh: best.cap },
            label: 'Inspect ' + best.cap + ' kWh|' + best.cap + ' kWh 검토',
          }
        : undefined,
      columns: [
        ['Capacity|용량', 'kWh'],
        ['Worst gap|최대 우선 미공급', 'kWh'],
        ['Worst start|최악 시작', 'h'],
        ['Clear|완전 충족 구간', '1'],
        ['Pass|통과', '1'],
      ],
      rows: options.map((x) => [x.cap, x.gap, x.start, x.clear, +x.ok]),
    }
  },
} satisfies Study
