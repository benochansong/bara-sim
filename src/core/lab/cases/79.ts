import { type Study, type Field, type Values } from '../model'
import { bank, follow } from './78'
export const wearFields: Field[] = [
  ['fadeRate', 'Capacity loss per 100 cycles|100회당 용량 감소', '%p', 0.5, 0, 20],
  ['wearRate', 'Throughput cost|처리 비용', 'KRW/kWh', 18, 0, 5000],
]
export function wear(p: Values, throughput: number) {
  const cycles = p.packKWh ? throughput / (2 * p.packKWh) : 0
  return { cycles, fade: Math.min(100, (cycles * p.fadeRate) / 100), fee: throughput * p.wearRate }
}
export default {
  id: 79,
  name: 'Throughput wear|배터리 사용량과 열화 가정',
  fields: [...bank, ...wearFields],
  note: 'Linear illustration from internal throughput. Capacity stays fixed in dispatch. Zero capacity counts as zero cycles.|내부 처리량에 비례하는 가상 열화입니다. 운전 용량은 고정이며 용량 0은 사이클도 0입니다.',
  solve(p, s) {
    let total = 0
    const rows = follow(p, s).map((h) => {
      const step = Math.abs(h.e - h.before)
      total += step
      const w = wear(p, total)
      return [h.end, w.cycles, total, w.fade, w.fee, step]
    })
    const w = wear(p, total)
    return {
      metrics: [
        ['Throughput|누적 처리량', total, 'kWh'],
        ['Equivalent cycles|등가 사이클', w.cycles, '1'],
        ['Loss estimate|감소 가정', w.fade, '%p'],
        ['Wear cost|처리 비용', w.fee, 'KRW'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Cycles|등가 사이클', '1'],
        ['Throughput|누적 처리량', 'kWh'],
        ['Capacity loss|용량 감소', '%p'],
        ['Cost|비용', 'KRW'],
        ['Interval volume|구간 처리량', 'kWh'],
      ],
      rows,
    }
  },
} satisfies Study
