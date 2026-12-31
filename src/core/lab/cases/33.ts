import { type Study, grid, type Field } from '../model'
import { shaft } from './32'
import { rotorFields } from './31'
const basis = [...shaft.slice(0, 3), rotorFields[3], rotorFields[4]]
export default {
  id: 33,
  name: 'Two-plane balance|두 평면 회전체 평형',
  note: 'Rigid rotor · ideal correction vectors at both ends. Zero magnitude uses 0°.|강체 회전계의 양단 가상 보정입니다. 크기 0의 각도는 0°로 둡니다.',
  fields: [
    ...basis,
    ['ub', 'Second unbalance|두 번째 불평형', 'g·mm', 240, 0, 1000000],
    ['angleA', 'First angle|첫 각도', '°', 30, -360, 360],
    ['angleB', 'Second angle|둘째 각도', '°', 135, -360, 360],
    ['atB', 'Second position|둘째 위치', '%', 75, 0, 100],
    ['radius', 'Correction radius|보정 반경', 'mm', 100, 1, 2000],
    ['fraction', 'Correction|보정 적용률', '%', 100, 0, 100],
  ],
  solve(p) {
    const rad = Math.PI / 180,
      load = (a: number, u: number) => [Math.cos(a * rad) * u, Math.sin(a * rad) * u]
    const A = load(p.angleA, p.disk * p.ecc),
      B = load(p.angleB, p.ub)
    const sum = A.map((v, i) => v + B[i]),
      right = A.map((v, i) => -(v * p.at + B[i] * p.atB) / 100),
      left = sum.map((v, i) => -v - right[i])
    const factor = ((p.rpm * Math.PI) / 30) ** 2 * 1e-6,
      scale = p.fraction / 100
    const phase = (v: number[]) =>
      Math.hypot(...v) < 1e-10 ? 0 : (Math.atan2(v[1], v[0]) / rad + 360) % 360
    const rows = grid(360, (u) => {
      const x = (v: number[]) =>
        factor * (v[0] * Math.cos(u * 2 * Math.PI) - v[1] * Math.sin(u * 2 * Math.PI))
      return [
        360 * u,
        x(sum),
        x(sum) + scale * (x(left) + x(right)),
        -x(right) * p.span * 0.001,
        (scale - 1) * x(right) * p.span * 0.001,
      ]
    })
    return {
      metrics: [
        ['Plane A|평면 A', Math.hypot(...left) / p.radius, 'g'],
        ['Angle A|보정각 A', phase(left), '°'],
        ['Plane B|평면 B', Math.hypot(...right) / p.radius, 'g'],
        ['Angle B|보정각 B', phase(right), '°'],
      ],
      columns: [
        ['Rotor angle|회전각', '°'],
        ['Force X|합력 X', 'N'],
        ['Remaining X|잔류력 X', 'N'],
        ['Moment|모멘트', 'N·m'],
        ['Residual|잔류 모멘트', 'N·m'],
      ],
      rows,
    }
  },
} satisfies Study
