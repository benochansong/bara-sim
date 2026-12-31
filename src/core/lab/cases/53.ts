import { type Study, ensure, type Field } from '../model'
import { rig, speed } from './51'
import { intersection } from './52'
import { example } from '../sources'
export const count: Field = ['pumpCount', 'Installed pumps|설치 대수', '1', 3, 2, 8]
export default {
  id: 53,
  name: 'Parallel pumps|병렬 펌프',
  note: 'Identical pumps at equal speed · common header, no branch imbalance.|공통 배관의 동일 속도 펌프입니다. 분기별 손실 차이는 제외합니다.',
  fields: [...rig, speed, count],
  solve(p, { curve: c = example }) {
    ensure(Number.isInteger(p.pumpCount), 'Enter a whole pump count|설치 대수는 정수입니다')
    const rows = Array.from({ length: p.pumpCount }, (_, i) => {
      const n = i + 1,
        m = intersection(p, c, n, p.speedPct / 100)
      ensure(
        m,
        'No measured intersection for ' + n + ' pumps|' + n + '대 운전점이 시험 범위를 벗어났습니다',
      )
      const { q, kw, head } = m.d
      return [n, q, q / n, kw, head, kw / (q * 3.6)]
    })
    const end = rows[rows.length - 1]
    return {
      metrics: [
        ['Bank flow|총 유량', end[1], 'L/s'],
        ['Per pump|대당 유량', end[2], 'L/s'],
        ['Flow vs one|단독 대비', end[1] / rows[0][1], '×'],
        ['Bank power|총전력', end[3], 'kW'],
      ],
      columns: [
        ['Running pumps|가동 대수', '1'],
        ['Bank flow|총 유량', 'L/s'],
        ['Per pump|대당 유량', 'L/s'],
        ['Power|전력', 'kW'],
        ['Head|양정', 'm'],
        ['Specific energy|비에너지', 'kWh/m³'],
      ],
      rows,
    }
  },
} satisfies Study
