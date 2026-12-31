import { type Study, grid, ensure } from '../model'
import { plantFields, simulate } from './44'
export default {
  id: 45,
  name: 'Storage sizing|축열 용량 비교',
  note: 'Combined shortfall = unmet heat + net storage withdrawal. Only sampled sizes are compared.|합산 부족은 미공급열과 순 저장 감소의 합입니다. 표본 용량만 비교합니다.',
  fields: [
    ...plantFields.slice(1),
    ['minVol', 'Lower volume|최소 용량', 'L', 500, 50, 100000],
    ['maxVol', 'Upper volume|최대 용량', 'L', 6000, 50, 100000],
    ['allow', 'Shortfall target|부족 목표', 'kWh', 2, 0, 10000],
  ],
  solve(p) {
    ensure(p.minVol < p.maxVol, 'Check volume range|용량 범위를 확인하세요')
    const rows = grid(80, (x) => {
      const volume = p.minVol + (p.maxVol - p.minVol) * x,
        d = simulate({ ...p, litres: volume })
      const debit = Math.max(d.initial - d.E, 0),
        gap = debit + d.unmet
      return [volume, gap, d.unmet, debit, d.power, d.lost, +(gap <= p.allow)]
    })
    const valid = rows.filter((r) => r[6]),
      best = rows.reduce((a, b) => (a[1] <= b[1] ? a : b))
    return {
      metrics: [
        ['Within target|목표 내 후보', valid.length, '/81'],
        ['Min shortfall|최소 부족', best[1], 'kWh'],
        [
          valid.length ? 'Smallest meeting target|목표 내 최소 용량' : 'Lowest gap case|최소 부족 후보',
          valid.length ? valid[0][0] : best[0],
          'L',
        ],
        ['Heat at lower bound|하한 용량 미공급열', rows[0][2], 'kWh'],
      ],
      columns: [
        ['Volume|용량', 'L'],
        ['Combined gap|합산 부족', 'kWh'],
        ['Unmet|미공급열', 'kWh'],
        ['Storage debit|저장 감소', 'kWh'],
        ['Input power use|전력량', 'kWh'],
        ['Loss|손실', 'kWh'],
        ['Meets target|목표 충족', '1'],
      ],
      rows,
    }
  },
} satisfies Study
