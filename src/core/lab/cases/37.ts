import { type Study, grid, ensure, type Values, type Field } from '../model'
import { line, loss, g } from './36'
export const pumpFields: Field[] = [
  ...line,
  ['rise', 'Static head|정수두', 'm', 8, 0, 1000],
  ['shut', 'Shutoff head|체절 양정', 'm', 40, 1, 1500],
  ['zeroFlow', 'Zero-head flow|무양정 유량', 'L/s', 22, 0.01, 5000],
  ['speedPct', 'Speed ratio|회전수 비율', '%', 100, 10, 150],
  ['eta', 'Efficiency|효율', '%', 78, 1, 100],
]
export const pump = (p: Values, q: number) => p.shut * ((p.speedPct / 100) ** 2 - (q / p.zeroFlow) ** 2)
export const system = (p: Values, q: number) => p.rise + loss(p, q)[0]
export function root(fn: (q: number) => number, high: number) {
  let low = 0
  for (let i = 0; i < 64; i++) {
    const m = (low + high) / 2
    if (fn(m) > 0) low = m
    else high = m
  }
  return (low + high) / 2
}
export function duty(p: Values) {
  ensure(pump(p, 0) > p.rise, 'Insufficient pump head|정수두보다 체절 양정이 낮거나 같습니다')
  const q = root((x) => pump(p, x) - system(p, x), (p.zeroFlow * p.speedPct) / 100),
    h = system(p, q)
  ensure(Math.abs(pump(p, q) - h) < 1e-6, 'No intersection|교점 계산 실패')
  return { q, h, kw: (((p.rho * g * q * h) / 1e6) * 100) / p.eta }
}
export default {
  id: 37,
  name: 'Pump duty point|펌프 운전점',
  note: 'Ideal quadratic curve and fixed combined efficiency.|이차 양정 곡선과 일정한 종합 효율을 가정합니다.',
  fields: [...pumpFields],
  solve(p) {
    const d = duty(p)
    return {
      metrics: [
        ['Operating flow|운전 유량', d.q, 'L/s'],
        ['Head|양정', d.h, 'm'],
        ['Hydraulic power|수동력', (d.kw * p.eta) / 100, 'kW'],
        ['Input power|입력전력', d.kw, 'kW'],
      ],
      columns: [
        ['Flow|유량', 'L/s'],
        ['Head margin|양정 차', 'm'],
        ['Pump|펌프', 'm'],
        ['System|시스템', 'm'],
        ['Input power|입력전력', 'kW'],
      ],
      rows: grid(200, (u) => {
        const q = (u * p.zeroFlow * p.speedPct) / 100,
          h = pump(p, q),
          s = system(p, q)
        return [q, h - s, h, s, (((p.rho * g * q * h) / 1e6) * 100) / p.eta]
      }),
    }
  },
} satisfies Study
