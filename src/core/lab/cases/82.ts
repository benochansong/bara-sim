import { type Values, type Study, type Field, ensure } from '../model'
import { type Sources, example } from '../sources'
import { stageFields, schedule } from './55'
import { duration } from './76'
export const supply: Field[] = [
  ...stageFields,
  ['waterSize', 'Water capacity|저수 용량', 'm³', 120, 1, 5000],
  ['waterStart', 'Initial water|초기 저수율', '%', 60, 0, 100],
  ['waterSet', 'Water target|목표 저수율', '%', 70, 0, 100],
  ['waterUse', 'Daytime draw|주간 사용량', 'L/s', 6, 0, 200],
  ['lateUse', 'Night draw|야간 사용량', 'L/s', 2, 0, 200],
]
export function reservoir(p: Values, s: Sources) {
  const operating = schedule(p, s.curve ?? example)
  function plan(v: number, t: number, goal: number, dt = duration) {
    const op = operating[Math.floor(t)],
      use = (t < 6 || t >= 22 ? p.lateUse : p.waterUse) * 3.6 * dt,
      full = op.q * 3.6 * dt
    const required = full
      ? op.kw * Math.min(1, Math.max(0, ((p.waterSize * goal) / 100 - v + use) / full))
      : 0
    function deliver(power: number) {
      ensure(power >= -1e-8 && power <= required + 1e-7, 'Pump power invalid|급수 전력 오류')
      const pumped = op.kw ? (full * power) / op.kw : 0,
        served = Math.min(use, v + pumped),
        next = v + pumped - served
      ensure(next >= -1e-7 && next <= p.waterSize + 1e-7, 'Volume limit|저수 한도 초과')
      return { next, served, pumped, missing: use - served }
    }
    return { required, deliver }
  }
  return { initial: (p.waterSize * p.waterStart) / 100, plan }
}
export default {
  id: 82,
  name: 'Water buffer|급수 예비량',
  fields: supply,
  note: 'Average pump duty at the selected operating point. Constant head within an interval. Night 22–06.|선택 운전점에서 가동 시간 비율로 양수합니다. 구간 내 일정 양정, 야간 22~06시 가정입니다.',
  solve(p, s) {
    const water = reservoir(p, s)
    let v = water.initial,
      total = 0,
      sent = 0,
      missing = 0
    const rows = Array.from({ length: 288 }, (_, i) => {
      const a = water.plan(v, (i + 0.5) / 12, p.waterSet),
        d = a.deliver(a.required)
      v = d.next
      total += a.required * duration
      sent += d.served
      missing += d.missing
      return [(i + 1) * 5, v, d.pumped, d.served, d.missing, a.required]
    })
    return {
      metrics: [
        ['Power use|전력량', total, 'kWh'],
        ['End volume|종료 수량', v, 'm³'],
        ['Delivered|공급', sent, 'm³'],
        ['Shortfall|부족', missing, 'm³'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Stored|저수량', 'm³'],
        ['Pumped|양수량', 'm³'],
        ['Delivered|공급', 'm³'],
        ['Unmet|부족', 'm³'],
        ['Power|전력', 'kW'],
      ],
      rows,
    }
  },
} satisfies Study
