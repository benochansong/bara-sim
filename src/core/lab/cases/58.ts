import { type Study, type Field, type Values, type Result } from '../model'
import { trajectory, vessel } from './56'
export const regulators: Field[] = [
  ...vessel,
  ['setPct', 'Set point|목표 수위', '%', 60, 1, 99],
  ['gainP', 'P gain|비례 이득', '1', 4, 0, 30],
  ['gainI', 'I gain|적분 이득', '1/s', 0.035, 0, 1],
]
export function controller(p: Values) {
  let integral = 0
  return (reading: number, block = false) => {
    const error = p.setPct - reading
    const raw = p.gainP * error + integral
    if (!block && !((raw >= 100 && error > 0) || (raw <= 0 && error < 0))) integral += p.gainI * error
    return block ? 0 : p.feedMax * Math.max(0, Math.min(1, raw / 100))
  }
}
export function indicators(p: Values, r: Result) {
  const a = r.rows.slice(1),
    error = a.map((row) => Math.abs(row[1] - p.setPct))
  for (const row of r.rows) row.push(p.setPct)
  r.columns.push(['Target|목표', '%'])
  r.pair = [1, 9]
  r.metrics = [
    ['Absolute error integral|절대오차 적분', error.reduce((s, v) => s + v, 0), '%p·s'],
    ['Last 60 s MAE|끝 60초 평균오차', error.slice(-60).reduce((s, v) => s + v, 0) / 60, '%p'],
    ['Saturated|포화 시간', a.filter((row) => row[2] === 0 || row[2] === p.feedMax).length, 's'],
    ['Final level|종료 수위', a.at(-1)![1], '%'],
  ]
  return r
}
export default {
  id: 58,
  name: 'PI feedback|PI 수위 제어',
  note: 'One-second PI update. Freeze integration when error drives output further into saturation.|1초 단위 PI 제어로 포화를 더 키우는 방향의 적분은 정지합니다.',
  fields: regulators,
  solve(p) {
    const regulate = controller(p)
    return indicators(
      p,
      trajectory(p, (_, level) => ({ inlet: regulate(level) })),
    )
  },
} satisfies Study
