import { type Study, type Field, type Values, type Result, ensure } from '../model'
export const vessel: Field[] = [
  ['areaM', 'Tank area|단면적', 'm²', 4, 0.5, 100],
  ['depthM', 'Tank depth|깊이', 'm', 2, 0.5, 10],
  ['initialPct', 'Start level|초기 수위', '%', 40, 0, 100],
  ['feedMax', 'Feed limit|유입 한도', 'L/s', 30, 1, 500],
  ['drawA', 'Demand A|전반 수요', 'L/s', 8, 0, 500],
  ['drawB', 'Demand B|후반 수요', 'L/s', 20, 0, 500],
]
export type Valve = (t: number, level: number) => { inlet: number; sensor?: number; trip?: number }
export function trajectory(p: Values, act: Valve): Result {
  const cap = p.areaM * p.depthM * 1000,
    initial = (cap * p.initialPct) / 100
  let v = initial,
    inlet = 0,
    supply = 0,
    spill = 0,
    short = 0
  const rows = [[0, p.initialPct, 0, 0, 0, 0, 0, p.initialPct, 0]]
  for (let t = 0; t < 600; t++) {
    const cmd = act(t, (v / cap) * 100),
      q = cmd.inlet,
      request = t < 300 ? p.drawA : p.drawB
    ensure(q >= 0 && q <= p.feedMax + 1e-8, 'Invalid inlet|유입 한도 위반')
    const actual = Math.min(v + q, request),
      excess = Math.max(0, v + q - actual - cap)
    v = Math.min(cap, v + q - actual)
    inlet += q
    supply += actual
    spill += excess
    short += request - actual
    rows.push([
      t + 1,
      (v / cap) * 100,
      q,
      request,
      actual,
      excess,
      request - actual,
      cmd.sensor ?? rows[t][1],
      cmd.trip ?? 0,
    ])
  }
  ensure(Math.abs(initial + inlet - supply - spill - v) < 1e-6, 'Water imbalance|물수지 오류')
  return {
    metrics: [
      ['Final level|종료 수위', (v / cap) * 100, '%'],
      ['Delivered|공급량', supply / 1000, 'm³'],
      ['Spill|넘침', spill / 1000, 'm³'],
      ['Shortfall|부족', short / 1000, 'm³'],
    ],
    columns: [
      ['Time|시각', 's'],
      ['Level|수위', '%'],
      ['Inlet|유입', 'L/s'],
      ['Request|수요', 'L/s'],
      ['Delivered|공급', 'L/s'],
      ['Spill|넘침', 'L/s'],
      ['Shortfall|부족', 'L/s'],
      ['Start reading|시작 측정값', '%'],
      ['Cutout|차단', '1'],
    ],
    rows,
  }
}
export default {
  id: 56,
  name: 'Tank balance|수위와 물수지',
  note: 'One-second intervals. Demand switches at 300 s. Row 0 is the initial state. Fixed inflow.|1초 간격, 300초에 수요 전환. 0행은 초기 상태입니다. 일정 유입을 가정합니다.',
  fields: [...vessel, ['manualPct', 'Manual output|수동 출력', '%', 50, 0, 100]],
  solve(p) {
    return trajectory(p, () => ({ inlet: (p.feedMax * p.manualPct) / 100 }))
  },
} satisfies Study
