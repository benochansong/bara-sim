import { type Study, type Values, type Field, ensure } from '../model'
import { drive, matchSpeed } from './54'
import { count } from './53'
import { example, type Curve } from '../sources'
export const stageFields: Field[] = [...drive, count, ['quiet', 'Night flow|야간 유량', '%', 60, 0, 100]]
export function schedule(p: Values, c: Curve) {
  ensure(Number.isInteger(p.pumpCount), 'Whole pump count required|대수는 정수입니다')
  function choose(q: number) {
    if (!q) return { q, n: 0, s: 0, kw: 0, gap: 0, choices: 0 }
    const options = []
    for (let n = 1; n <= p.pumpCount; n++) {
      const a = matchSpeed(p, c, q, n)
      if (a) options.push(a.d)
    }
    ensure(
      options.length,
      'No feasible pump count at ' +
        q.toFixed(3) +
        ' L/s|가능한 펌프 조합 없음 · ' +
        q.toFixed(3) +
        ' L/s',
    )
    options.sort((a, b) => a.kw - b.kw)
    return {
      ...options[0],
      q,
      gap: options[options.length - 1].kw - options[0].kw,
      choices: options.length,
    }
  }
  const day = choose(p.flowSet),
    night = choose((p.flowSet * p.quiet) / 100)
  return Array.from({ length: 24 }, (_, t) => (t < 6 || t >= 22 ? night : day))
}
export default {
  id: 55,
  name: 'Pump staging|가동 대수 계획',
  note: 'Night 22–06. Lowest input power at each flow. Gap is relative to the highest feasible power. No start costs.|야간 22~06시. 유량별 최소 전력을 선택합니다. 차이는 가능한 최대 전력 대비이며 기동 비용은 제외합니다.',
  fields: stageFields,
  solve(p, { curve: c = example }) {
    const d = schedule(p, c),
      v = d.reduce((a, b) => a + b.q * 3.6, 0),
      energy = d.reduce((a, b) => a + b.kw, 0)
    return {
      metrics: [
        ['Volume|급수량', v, 'm³'],
        ['Energy|소비량', energy, 'kWh'],
        ['Specific energy|비에너지', energy / v, 'kWh/m³'],
        ['Candidate gap|후보 차이', d.reduce((a, b) => a + b.gap, 0), 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Power|전력', 'kW'],
        ['Flow|유량', 'L/s'],
        ['Pumps|가동 대수', '1'],
        ['Speed|속도', '%'],
        ['Options|조합 수', '1'],
        ['Power gap|전력 차', 'kW'],
      ],
      rows: d.map((h, i) => [i + 1, h.kw, h.q, h.n, h.s * 100, h.choices, h.gap]),
    }
  },
} satisfies Study
