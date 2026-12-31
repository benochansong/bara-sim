import { type Study } from '../model'
import { demoSeries } from '../sources'
import { reviewFields, assess } from './98'
import { prepared } from './84'
export default {
  id: 99,
  name: 'Scenario package|시나리오 패키지',
  fields: reviewFields,
  note: 'The package contains inputs, original 5 min readings and the pump curve. Reload recalculates the study. Check source before sharing.|입력, 원본 5분 기록과 펌프 곡선을 포함합니다. 복원하면 다시 계산합니다. 공유 전 출처를 확인하세요.',
  solve(p, s) {
    const raw = s.intervals ?? demoSeries,
      a = prepared(p, s),
      { checks } = assess(p, a)
    const days: number[][] = []
    const rows = a.map((h, i) => {
      const [, x, y] = raw[i],
        d = Math.floor(i / 288)
      if (!days[d]) days.push([d + 1, 0, 0, 0, 0, 0])
      const row = days[d]
      row[1] += x * h.dt
      row[2] += h.base * h.dt
      row[3] += y * h.dt
      row[4] += h.pv * h.dt
      row[5] += h.offline ? 5 : 0
      return [h.end, x, h.base, y, h.pv, +h.offline]
    })
    return {
      checks,
      rows,
      pair: [1, 2],
      metrics: [
        ['Days|일수', days.length, 'd'],
        ['Records|자료 수', a.length, '1'],
        ['External series|외부 기록', +!!s.intervals, '1'],
        ['External curve|외부 곡선', +!!s.curve, '1'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Raw load|원본 수요', 'kW'],
        ['Scaled load|적용 수요', 'kW'],
        ['Raw PV|원본 발전', 'kW'],
        ['Scaled PV|적용 발전', 'kW'],
        ['Outage|정전', '1'],
      ],
      summary: {
        columns: [
          ['Day|일', '1'],
          ['Raw base|원본 수요', 'kWh'],
          ['Applied|적용 수요', 'kWh'],
          ['Raw PV|원본 발전', 'kWh'],
          ['Applied PV|적용 발전', 'kWh'],
          ['Outage|정전', 'min'],
        ],
        rows: days,
      },
    }
  },
} satisfies Study
