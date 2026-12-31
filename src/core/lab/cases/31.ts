import { type Study, grid, ensure, type Values, type Field } from '../model'
export const rotorFields: Field[] = [
  ['disk', 'Rotor mass|회전체 질량', 'kg', 12, 0.1, 5000],
  ['shaftK', 'Lateral stiffness|횡강성', 'N/m', 1800000, 1, 1e10],
  ['zeta', 'Damping ζ|감쇠비 ζ', '1', 0.06, 0.001, 1],
  ['ecc', 'Eccentricity|편심', 'µm', 40, 0, 5000],
  ['rpm', 'Operating speed|운전 회전수', 'rpm', 3000, 0, 60000],
  ['top', 'Sweep end|탐색 상한', 'rpm', 7500, 100, 60000],
]
export const rotorSpeed = (p: Values) => (Math.sqrt(p.shaftK / p.disk) * 30) / Math.PI
export function rotor(p: Values, rpm: number) {
  const ratio = rpm / rotorSpeed(p),
    a = 1 - ratio ** 2,
    b = 2 * p.zeta * ratio
  return [
    rpm,
    (p.ecc * ratio ** 2) / Math.hypot(a, b),
    (Math.atan2(b, a) * 180) / Math.PI,
    p.disk * p.ecc * 1e-6 * ((rpm * Math.PI) / 30) ** 2,
  ]
}
export default {
  id: 31,
  name: 'Rotor response|회전체 불평형 응답',
  note: 'Linear isotropic disk · constant spin, no gyroscopic moments.|등방성 단일 디스크 · 회전수별 정상 응답, 자이로 모멘트 제외',
  fields: [...rotorFields],
  solve(p) {
    ensure(p.rpm <= p.top, 'Operating speed exceeds sweep|운전 회전수가 탐색 상한을 초과합니다')
    const operating = rotor(p, p.rpm),
      critical = rotorSpeed(p)
    const rows = grid(500, (u) => rotor(p, p.top * u))
    return {
      metrics: [
        ['Natural speed|고유 회전수', critical, 'rpm'],
        ['At speed|운전 변위', operating[1], 'µm'],
        ['Phase lag|위상 지연', operating[2], '°'],
        ['Sampled peak|표본 최대', Math.max(...rows.map((x) => x[1])), 'µm'],
      ],
      columns: [
        ['Speed|회전수', 'rpm'],
        ['Displacement|변위', 'µm'],
        ['Phase lag|위상 지연', '°'],
        ['Force|가진력', 'N'],
      ],
      rows,
    }
  },
} satisfies Study
