import { type Study, grid, ensure, type Values, type Field } from '../model'
import { rotorFields } from './31'
export const shaft: Field[] = [
  rotorFields[0],
  ['span', 'Bearing span|지간', 'mm', 800, 50, 8000],
  ['at', 'Disk position|디스크 위치', '%', 50, 1, 99],
  ['od', 'Outer diameter|외경', 'mm', 40, 2, 800],
  ['bore', 'Bore|내경', 'mm', 12, 0, 799],
  ['elastic', 'Modulus|탄성계수', 'GPa', 200, 0.1, 500],
]
export function section(p: Values) {
  ensure(p.bore < p.od && p.span >= 5 * p.od, 'Check bore and slenderness|내경과 세장비를 확인하세요')
  const L = p.span * 0.001,
    a = (L * p.at) / 100,
    b = L - a,
    I = (Math.PI * (p.od ** 4 - p.bore ** 4) * 1e-12) / 64,
    EI = p.elastic * 1e9 * I
  return { L, a, b, I, EI, K: (3 * EI * L) / (a * a * b * b) }
}
export default {
  id: 32,
  name: 'Shaft bending|축 굽힘과 베어링 반력',
  note: 'Simply supported, massless shaft. Disk weight only.|단순 지지, 축 자중 무시. 디스크 중량만 작용합니다.',
  fields: [...shaft],
  solve(p) {
    const { L, a, b, I, EI, K } = section(p),
      P = p.disk * 9.80665
    const rows = grid(200, (u) => {
      const x = L * u,
        l = x <= a ? x : L - x,
        r = x <= a ? b : a
      const y = (P * r * l * (L * L - r * r - l * l)) / (6 * L * EI),
        M = (P * r * l) / L
      return [x * 1000, y * 1e6, M, (M * p.od * 0.0005) / I / 1e6]
    })
    return {
      metrics: [
        ['Left bearing|좌측 반력', (P * b) / L, 'N'],
        ['Right bearing|우측 반력', (P * a) / L, 'N'],
        ['Disk stiffness|횡강성', K, 'N/m'],
        ['Natural speed|고유 회전수', (Math.sqrt(K / p.disk) * 30) / Math.PI, 'rpm'],
      ],
      columns: [
        ['Position|위치', 'mm'],
        ['Sag|처짐', 'µm'],
        ['Moment|모멘트', 'N·m'],
        ['Bending stress|굽힘응력', 'MPa'],
      ],
      rows,
    }
  },
} satisfies Study
