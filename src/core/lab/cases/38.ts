import { type Study, grid, ensure } from '../model'
import { loss } from './36'
import { pump, pumpFields, root } from './37'
export default {
  id: 38,
  name: 'Parallel branches|병렬 분기 유량',
  note: 'Two paths between the same nodes · shared fluid and roughness. A uses the main line.|같은 절점 사이의 두 경로가 유체와 조도를 공유합니다. A는 기본 배관입니다.',
  fields: [
    ...pumpFields,
    ['diamB', 'Branch B bore|B 내경', 'mm', 80, 10, 2000],
    ['lengthB', 'Branch B length|B 길이', 'm', 160, 1, 50000],
    ['valveB', 'Branch B K|B 국부 손실 K', '1', 6, 0, 500],
  ],
  solve(p) {
    const b = { ...p, diam: p.diamB, length: p.lengthB, local: p.valveB },
      max = (p.zeroFlow * p.speedPct) / 100
    ensure(pump(p, 0) > p.rise, 'Check static head|정수두를 낮추세요')
    function split(q: number) {
      const a = root((v) => loss(b, q - v)[0] - loss(p, v)[0], q),
        dh = loss(p, a)[0]
      ensure(Math.abs(loss(b, q - a)[0] - dh) < 1e-7 * (1 + dh), 'Branch balance failed|분기 수지 오류')
      return [q, a, q - a, p.rise + dh, pump(p, q) - p.rise - dh]
    }
    const q = root((v) => split(v)[4], max),
      point = split(q)
    ensure(Math.abs(point[4]) < 1e-6, 'Pump balance failed|펌프 양정 불일치')
    return {
      metrics: [
        ['Total|총 유량', q, 'L/s'],
        ['Branch A|분기 A', point[1], 'L/s'],
        ['Branch B|분기 B', point[2], 'L/s'],
        ['Shared head|공통 양정', point[3], 'm'],
      ],
      columns: [
        ['Total flow|총 유량', 'L/s'],
        ['Branch A|분기 A', 'L/s'],
        ['Branch B|분기 B', 'L/s'],
        ['System|시스템', 'm'],
        ['Margin|양정 차', 'm'],
      ],
      rows: grid(100, (u) => split(u * q * 1.05)),
    }
  },
} satisfies Study
