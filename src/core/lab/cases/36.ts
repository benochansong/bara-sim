import { type Study, grid, ensure, type Values, type Field } from '../model'
export const g = 9.80665
export const line: Field[] = [
  ['diam', 'Diameter|내경', 'mm', 100, 10, 2000],
  ['length', 'Length|길이', 'm', 200, 1, 50000],
  ['rho', 'Density|밀도', 'kg/m³', 998, 100, 2500],
  ['mu', 'Viscosity|점도', 'mPa·s', 1, 0.05, 500],
  ['rough', 'Roughness|조도', 'mm', 0.045, 0, 5],
  ['local', 'Local loss K|국부 손실 K', '1', 3, 0, 500],
]
export function loss(p: Values, q: number) {
  const D = p.diam / 1000,
    eps = p.rough / p.diam
  ensure(eps <= 0.05, 'Relative roughness above 5%|상대조도가 5%를 초과합니다')
  const v = (0.004 * q) / (Math.PI * D ** 2),
    re = (p.rho * Math.abs(v) * D) / (p.mu * 0.001)
  const turbulent = (x: number) => 0.25 / Math.log10(eps / 3.7 + 5.74 / x ** 0.9) ** 2
  const f = !re
    ? 0
    : re < 2000
      ? 64 / re
      : re >= 4000
        ? turbulent(re)
        : 0.032 + ((turbulent(4000) - 0.032) * (re - 2000)) / 2000
  return [(((f * p.length) / D + p.local) * v * Math.abs(v)) / (2 * g), v, re, f]
}
export default {
  id: 36,
  name: 'Pipe head loss|배관 압력 손실',
  note: 'Fully filled pipe · laminar 64/Re, linear transition to Swamee–Jain. f shown as zero at rest.|만관 · 층류 64/Re, 천이구간 선형 연결 후 Swamee–Jain. 정지 시 f는 0으로 표시합니다.',
  fields: [...line, ['flow', 'Flow|유량', 'L/s', 8, 0, 1000]],
  solve(p) {
    const [head, v, re, f] = loss(p, p.flow)
    const rows = grid(200, (u) => {
      const q = Math.max(1, p.flow * 1.5) * u,
        [h, s, r, d] = loss(p, q)
      return [q, h, (p.rho * g * h) / 1000, s, r, d]
    })
    return {
      metrics: [
        ['Pressure drop|압력 강하', (head * p.rho * g) / 1000, 'kPa'],
        ['Velocity|유속', v, 'm/s'],
        ['Reynolds|레이놀즈 수', re, '1'],
        ['Darcy f|마찰계수', f, '1'],
      ],
      columns: [
        ['Flow|유량', 'L/s'],
        ['Head loss|손실 수두', 'm'],
        ['Pressure drop|압력 강하', 'kPa'],
        ['Velocity|유속', 'm/s'],
        ['Re', '1'],
        ['Darcy f', '1'],
      ],
      rows,
    }
  },
} satisfies Study
