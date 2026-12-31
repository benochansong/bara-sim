import { type Study, type Field, type Values, ensure } from '../model'
import { batteryFields, bounds } from './64'
import { scales, timeline, duration } from './76'
import { target } from './77'
export const bank: Field[] = [
  ...scales,
  ...batteryFields.slice(-7),
  target,
  ['rateKW', 'Rise limit|출력 증가율', 'kW/min', 2, 0, 1000],
]
export function converter(p: Values, initial = bounds(p).start) {
  const { min, max, ed, ec } = bounds(p)
  let e = initial,
    prev = 0
  return (net: number, request: number, dt = duration) => {
    const rise = p.rateKW * dt * 60,
      before = e
    const charge = Math.max(
      0,
      Math.min(-net, -request, p.packKW, (max - e) / ec / dt, Math.max(-prev, 0) + rise),
    )
    const discharge = Math.max(
      0,
      Math.min(net, request, p.packKW, ((e - min) * ed) / dt, Math.max(prev, 0) + rise),
    )
    prev = discharge - charge
    e += dt * (charge * ec - discharge / ed)
    const loss = dt * (charge * (1 - ec) + discharge * (1 / ed - 1)),
      grid = net - prev
    ensure(
      Math.abs(before - e - loss - prev * dt) < 1e-6 && e >= min - 1e-6 && e <= max + 1e-6,
      'Storage balance failed|저장 수지 오류',
    )
    return { before, e, charge, discharge, loss, grid, output: prev, request }
  }
}
export function follow(p: Values, s: Parameters<typeof timeline>[1]) {
  const step = converter(p)
  return timeline(p, s).map((h) => {
    const net = h.base - h.pv,
      cmd = net < 0 ? net : Math.max(0, net - p.targetKW)
    return { ...h, ...step(net, cmd) }
  })
}
export default {
  id: 78,
  name: 'Storage response|저장장치 출력 응답',
  fields: bank,
  note: 'Positive output discharges. Rise limit per direction. Reductions are immediate. No grid charging.|양수 출력은 방전입니다. 방향별 증가율을 제한하며 감출력은 즉시 적용합니다. 계통 충전은 없습니다.',
  solve(p, s) {
    const a = follow(p, s)
    return {
      pair: [1, 2],
      metrics: [
        ['Import peak|수전 피크', Math.max(...a.map((h) => Math.max(0, h.grid))), 'kW'],
        ['Final storage|종료 저장량', a.at(-1)!.e, 'kWh'],
        ['Loss|변환 손실', a.reduce((v, h) => v + h.loss, 0), 'kWh'],
        ['Limited steps|제약 구간', a.filter((h) => Math.abs(h.output - h.request) > 1e-7).length, '1'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Output|출력', 'kW'],
        ['Command|명령', 'kW'],
        ['Grid net|순수전', 'kW'],
        ['Energy|저장량', 'kWh'],
        ['Loss|손실', 'kWh'],
      ],
      rows: a.map((h) => [h.end, h.output, h.request, h.grid, h.e, h.loss]),
    }
  },
} satisfies Study
