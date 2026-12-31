import { type Study, ensure, type Field, grid } from '../model'
import { example, type Curve } from '../sources'
import { line, g } from './36'
import { pumpFields } from './37'
export const speed = pumpFields.find((f) => f[0] === 'speedPct')!
export const rig: Field[] = [...line, pumpFields[6]]
export function sample(c: Curve, q: number, s: number, rho: number) {
  const x = q / s
  ensure(
    x >= c[0][0] - 1e-10 && x <= c[c.length - 1][0] + 1e-10,
    'Outside measured flow range|시험 유량 범위 밖입니다',
  )
  let l = 0,
    h = c.length - 1
  while (h - l > 1) {
    const i = (l + h) >> 1
    if (x < c[i][0]) h = i
    else l = i
  }
  const a = c[l],
    b = c[h],
    u = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])))
  const head = (a[1] + (b[1] - a[1]) * u) * s * s,
    eta = a[2] + (b[2] - a[2]) * u
  return { head, eta, kw: (rho * g * q * head) / 10000 / eta }
}
export default {
  id: 51,
  name: 'Pump curves|펌프 성능곡선',
  note: 'Linear segments · flow scales with speed, head with speed squared. Efficiency follows corresponding flow. No extrapolation.|구간 선형 보간 · 유량은 속도에, 양정은 속도의 제곱에 비례합니다. 대응 유량의 효율을 사용하며 외삽하지 않습니다.',
  fields: [line[2], speed, ['benchFlow', 'Test flow|시험 유량', 'L/s', 14, 0, 15000]],
  solve(p, { curve: c = example }) {
    const s = p.speedPct / 100,
      lo = c[0][0],
      hi = c[c.length - 1][0],
      d = sample(c, p.benchFlow, s, p.rho)
    const best = c.reduce((a, b) => (a[2] >= b[2] ? a : b))
    return {
      metrics: [
        ['Head|양정', d.head, 'm'],
        ['Efficiency|효율', d.eta, '%'],
        ['Electric power|입력전력', d.kw, 'kW'],
        ['Best efficiency flow|최고 효율 유량', best[0] * s, 'L/s'],
      ],
      columns: [
        ['Flow|유량', 'L/s'],
        ['Head|양정', 'm'],
        ['Efficiency|효율', '%'],
        ['Power|전력', 'kW'],
      ],
      rows: Array.from(
        new Set([...grid(150, (u) => [lo + (hi - lo) * u]).flat(), ...c.map((a) => a[0])]),
      )
        .sort((a, b) => a - b)
        .map((x) => {
          const q = x * s,
            d = sample(c, q, s, p.rho)
          return [q, d.head, d.eta, d.kw]
        }),
    }
  },
} satisfies Study
