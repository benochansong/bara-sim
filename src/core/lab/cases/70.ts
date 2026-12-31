import { type Study } from '../model'
import { profileDay } from './63'
import { sizes, sizeFields } from './69'
export default {
  id: 70,
  name: 'Reserve matrix|용량과 보존율 비교',
  note: 'Compare worst priority shortfall by capacity and hold percentage. Passing combinations first, then smaller capacity and lower hold. Select any cell to inspect all start times.|용량과 보존율마다 최대 우선 미공급량을 비교합니다. 통과 여부, 작은 용량, 낮은 보존율 순입니다. 칸을 선택하면 시각별 검토로 이동합니다.',
  fields: sizeFields,
  solve(p, data) {
    const day = profileDay(p, data)
    const holds = [...new Set([0, 20, 40, 60, 80, 100, p.holdPct])].sort((a, b) => a - b)
    const all = holds.flatMap((hold) => sizes({ ...p, holdPct: hold }, day).map((x) => ({ ...x, hold })))
    all.sort((a, b) => Number(b.ok) - Number(a.ok) || a.cap - b.cap || a.hold - b.hold)
    const first = all.find((a) => a.ok)
    return {
      metrics: [
        ['Passing pairs|통과 조합', all.filter((x) => x.ok).length, '1'],
        ['Pairs|전체 조합', all.length, '1'],
        ['Best gap|최소 미공급', Math.min(...all.map((x) => x.gap)), 'kWh'],
        ['Tolerance|허용량', p.allowGap, 'kWh'],
      ],
      transfer: first
        ? {
            id: 68,
            values: { packKWh: first.cap, holdPct: first.hold },
            label:
              'First pass · ' +
              first.cap +
              ' kWh / ' +
              first.hold +
              '%|첫 통과 · ' +
              first.cap +
              ' kWh / ' +
              first.hold +
              '%',
          }
        : undefined,
      columns: [
        ['Index|순번', '1'],
        ['Worst gap|최대 우선 미공급', 'kWh'],
        ['Capacity|용량', 'kWh'],
        ['Hold|보존율', '%'],
        ['Worst start|최악 시작', 'h'],
        ['Pass|통과', '1'],
      ],
      rows: all.map((x, i) => [i + 1, x.gap, x.cap, x.hold, x.start, +x.ok]),
    }
  },
} satisfies Study
