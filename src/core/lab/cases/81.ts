import { type Study, type Field, type Values, ensure } from '../model'
import { plantFields, profile, storeSize } from './44'
import { tank } from './41'
import { duration } from './76'
export const heating: Field[] = [
  ...plantFields,
  ['heatSet', 'Thermal target|목표 저장률', '%', 55, 0, 100],
]
export function thermal(p: Values) {
  const size = storeSize(p),
    ua = tank(p).ua / 1000
  const temp = (e: number) => p.cold + ((p.hot - p.cold) * e) / size
  function plan(e: number, t: number, goal: number, dt = duration) {
    const { cop, demand } = profile(p, t),
      loss = Math.min(e, ua * (temp(e) - p.room) * dt)
    const required = Math.max(0, Math.min(p.hp, demand + ((goal * size) / 100 - e + loss) / dt)) / cop
    function deliver(power: number) {
      ensure(power >= -1e-8 && power <= required + 1e-7, 'Invalid heat power|가열 전력 범위 오류')
      const heat = power * cop * dt,
        available = e - loss + heat,
        served = Math.min(available, demand * dt),
        next = available - served
      ensure(next >= -1e-7 && next <= size + 1e-7, 'Heat limit|열저장 범위 초과')
      return { next, loss, served, missing: demand * dt - served, heat, temp: temp(next), cop }
    }
    return { required, deliver }
  }
  return { size, initial: (size * p.fill) / 100, plan }
}
export default {
  id: 81,
  name: 'Heat buffer|축열 예비량',
  fields: heating,
  note: 'One day · ideal modulation and mixed buffer. Supply can use heat generated within the interval.|하루 기준, 완전 혼합과 출력 연속 제어를 가정합니다. 같은 구간의 가열량을 사용할 수 있습니다.',
  solve(p) {
    const tank = thermal(p)
    let e = tank.initial,
      total = 0,
      loss = 0,
      missing = 0
    const rows = Array.from({ length: 288 }, (_, i) => {
      const a = tank.plan(e, (i + 0.5) / 12, p.heatSet),
        d = a.deliver(a.required)
      e = d.next
      total += a.required * duration
      loss += d.loss
      missing += d.missing
      return [(i + 1) * 5, e, d.temp, a.required, d.heat, d.served, d.loss, d.missing]
    })
    return {
      metrics: [
        ['Electricity|전력량', total, 'kWh'],
        ['Final heat|종료 열량', e, 'kWh'],
        ['Loss|손실', loss, 'kWh'],
        ['Unmet|미공급', missing, 'kWh'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Stored|저장', 'kWh'],
        ['Temperature|온도', '°C'],
        ['Power|전력', 'kW'],
        ['Generated|가열', 'kWh'],
        ['Served|공급', 'kWh'],
        ['Loss|손실', 'kWh'],
        ['Unmet|미공급', 'kWh'],
      ],
      rows,
    }
  },
} satisfies Study
