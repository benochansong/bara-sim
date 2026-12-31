import { type Study, grid } from '../model'
import valve, { wave } from './39'
export default {
  id: 40,
  name: 'Closure comparison|밸브 폐쇄 곡선 비교',
  note: 'Cards use the entered time. Curves sweep 65 durations. Ideal velocities, not valve positions.|지표는 입력 시간, 곡선은 65개 조건입니다. 실제 밸브 개도와 유속의 차이에 유의하세요.',
  fields: [...valve.fields, ['cycles', 'Sweep end|왕복 배수', '1', 6, 2, 16]],
  solve(p) {
    const selected = wave(p, p.closing, false),
      alt = wave(p, p.closing, true)
    const rows = grid(64, (u) => {
      const t = u * selected.round * p.cycles,
        a = wave(p, t, false),
        b = wave(p, t, true)
      return [t, a.high, b.high, a.low, b.low, Math.max(a.high, -a.low) - Math.max(b.high, -b.low)]
    })
    return {
      metrics: [
        ['Linear max|선형 최대', selected.high, 'kPa'],
        ['Cosine max|코사인 최대', alt.high, 'kPa'],
        ['Linear min|선형 최소', selected.low, 'kPa'],
        ['Cosine min|코사인 최소', alt.low, 'kPa'],
      ],
      columns: [
        ['Closing time|폐쇄 시간', 's'],
        ['Linear +|선형 최대', 'kPa'],
        ['Cosine +|코사인 최대', 'kPa'],
        ['Linear −|선형 최소', 'kPa'],
        ['Cosine −|코사인 최소', 'kPa'],
        ['Peak difference|첨두 절댓값 차', 'kPa'],
      ],
      rows,
    }
  },
} satisfies Study
