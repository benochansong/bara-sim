import { type Study, ensure } from '../model'
import runup from './34'
import { spectrum } from '../../numerical/signals'
export function orders(x: number[]) {
  const mean = x.reduce((a, b) => a + b, 0) / x.length
  return spectrum(
    x.map((v) => v - mean),
    32,
    'Hann',
  ).points
}
export default {
  id: 35,
  name: 'Order tracking|회전 차수 분석',
  note: 'Last complete revolutions · 32 samples/rev, Hann, order resolution 1 / turns. Simulation X only.|마지막 완전 회전 구간 · 회전당 32표본, Hann, 차수 간격은 회전 수의 역수입니다. 계산 X축 전용입니다.',
  fields: [...runup.fields, ['turns', 'Revolutions|분석 회전 수', 'rev', 16, 2, 64]],
  solve(p) {
    const data = runup.solve(p).rows,
      f = p.rpm / 60,
      lastTurn = Math.floor(f * (p.ramp / 2 + p.hold))
    ensure(
      [2, 4, 8, 16, 32, 64].includes(p.turns) && p.turns <= lastTurn,
      'Select 2, 4, 8, 16, 32 or 64 complete turns|전체 회전 수 안에서 2·4·8·16·32·64 중 선택하세요',
    )
    const start = lastTurn - p.turns
    const time = (turn: number) =>
      turn < (f * p.ramp) / 2 ? Math.sqrt((2 * turn * p.ramp) / f) : turn / f + p.ramp / 2
    let j = 0
    const signal = Array.from({ length: p.turns * 32 }, (_, i) => {
      const t = time(start + i / 32)
      while (j + 2 < data.length && data[j + 1][0] < t) j++
      const a = data[j],
        b = data[j + 1]
      return a[2] + ((t - a[0]) / (b[0] - a[0])) * (b[2] - a[2])
    })
    const rows = orders(signal),
      best = rows.slice(1).reduce((a, b) => (a[1] >= b[1] ? a : b))
    return {
      metrics: [
        ['1X', rows[p.turns][1], 'µm'],
        ['2X', rows[2 * p.turns][1], 'µm'],
        ['Peak order|최대 차수', best[1] === 0 ? 0 : best[0], 'X'],
        ['Start time|시작 시각', time(start), 's'],
      ],
      columns: [
        ['Order|회전 차수', 'X'],
        ['Amplitude|진폭', 'µm'],
        ['Phase|위상', 'rad'],
      ],
      rows,
    }
  },
} satisfies Study
