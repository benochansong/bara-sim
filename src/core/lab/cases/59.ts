import { type Study, type Values, type Field, ensure } from '../model'
import { trajectory } from './56'
import { controller, regulators, indicators } from './58'
export const faultFields: Field[] = [
  ...regulators,
  ['sensorSec', 'Sensor lag|센서 시정수', 's', 5, 0, 90],
  ['faultSec', 'Bias starts|편향 시작', 's', 160, 0, 600],
  ['biasPct', 'Bias|편향', '%p', -30, -100, 100],
  ['stopPct', 'Cutout|차단 수위', '%', 82, 10, 100],
  ['restartPct', 'Reopen|복귀 수위', '%', 68, 0, 99],
]
export function faultTrial(p: Values) {
  ensure(
    Number.isInteger(p.faultSec) && p.restartPct < p.stopPct,
    'Check whole seconds and cutout band|시작 시각은 정수이며 복귀 수위가 차단 수위보다 낮아야 합니다',
  )
  const control = controller(p),
    alpha = p.sensorSec ? -Math.expm1(-1 / p.sensorSec) : 1
  let filtered = p.initialPct,
    trip = false
  return trajectory(p, (t, level) => {
    filtered += alpha * (level - filtered)
    const sensor = Math.max(0, Math.min(100, filtered + (t >= p.faultSec ? p.biasPct : 0)))
    if (level >= p.stopPct) trip = true
    if (level <= p.restartPct) trip = false
    return { sensor, trip: +trip, inlet: control(sensor, trip) }
  })
}
export default {
  id: 59,
  name: 'Sensor fault|수위 센서 이상',
  note: 'Ideal independent cutout. Measured level at interval start, actual at end. Example logic only.|독립 차단을 가정합니다. 초 시작의 센서값과 종료 수위를 표시하는 교육용 예제입니다.',
  fields: faultFields,
  solve(p) {
    const r = faultTrial(p),
      spill = r.metrics[2],
      a = r.rows
    indicators(p, r)
    r.metrics = [
      [
        'Max reading error|최대 측정오차',
        Math.max(...a.slice(1).map((row, i) => Math.abs(row[7] - a[i][1]))),
        '%p',
      ],
      ['Cutout active|차단 시간', a.reduce((s, row) => s + row[8], 0), 's'],
      ['Highest level|최고 수위', Math.max(...a.map((row) => row[1])), '%'],
      spill,
    ]
    r.pair = [1, 7]
    return r
  },
} satisfies Study
