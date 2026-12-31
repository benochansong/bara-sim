import { type Study, ensure, type Values, type Field } from '../model'
import { tankFields, capacity, tank } from './41'
export const plantFields: Field[] = [
  ...tankFields,
  ['cold', 'Storage minimum|저장 하한', '°C', 35, 5, 80],
  ['hot', 'Storage maximum|저장 상한', '°C', 60, 10, 95],
  ['fill', 'Initial charge|초기 충전율', '%', 50, 0, 100],
  ['hp', 'Thermal capacity|열출력 한도', 'kW', 12, 0, 1000],
  ['source', 'Mean source|평균 열원', '°C', 8, -30, 35],
  ['carnot', 'Carnot fraction|카르노 비율', '%', 42, 10, 65],
  ['load', 'Base heat|기저 열부하', 'kW', 4, 0, 500],
  ['extra', 'Peak addition|피크 추가', 'kW', 14, 0, 500],
]
export function storeSize(p: Values) {
  ensure(
    p.hot > p.cold && p.cold >= p.room && p.hot > p.source + 5,
    'Check storage and source temperatures|저장 온도와 열원 범위를 확인하세요',
  )
  return capacity(p) * (p.hot - p.cold)
}
export function profile(p: Values, t: number) {
  const source = p.source + 5 * Math.sin(((t - 8) * Math.PI) / 12)
  const cop = Math.max(1, Math.min(8, (p.carnot * 0.01 * (p.hot + 273.15)) / (p.hot - source)))
  const demand = p.load + ((t >= 7 && t < 10) || (t >= 17 && t < 21) ? p.extra : 0)
  return { source, cop, demand }
}
export function simulate(p: Values) {
  const size = storeSize(p),
    initial = (size * p.fill) / 100,
    ua = tank(p).ua * 0.001
  let E = initial,
    on = E < 0.5 * size,
    power = 0,
    unmet = 0,
    generated = 0,
    lost = 0,
    requested = 0
  const rows = Array.from({ length: 288 }, (_, i) => {
    const t = i / 12,
      { source, cop, demand } = profile(p, t),
      loss = Math.min(E, (ua * (p.cold + ((p.hot - p.cold) * E) / size - p.room)) / 12)
    if (E <= 0.25 * size) on = true
    if (E >= 0.95 * size) on = false
    const output = on ? Math.min(p.hp, (size - E + loss) * 12 + demand) : 0
    const net = E - loss + (output - demand) / 12,
      short = Math.max(0, -net)
    E = Math.max(0, net)
    power += output / cop / 12
    generated += output / 12
    lost += loss
    requested += demand / 12
    unmet += short
    return [(i + 1) / 12, E, demand, output, output / cop, cop, source, short * 12]
  })
  const error = initial + generated - lost - requested + unmet - E
  ensure(Math.abs(error) < 1e-6, 'Thermal balance|열수지 오류')
  return { size, initial, power, unmet, lost, generated, requested, E, error, rows }
}
export default {
  id: 44,
  name: 'Heat pump|열펌프와 축열 운전',
  note: '5-minute model · assumed COP, 25/95% switching, morning/evening peaks. No auxiliary heater.|5분 간격, 가정 COP 및 충전율 25/95% 제어, 아침·저녁 피크. 보조열원 제외.',
  fields: [...plantFields],
  solve(p) {
    const d = simulate(p)
    return {
      metrics: [
        ['Usable storage|가용 열량', d.size, 'kWh'],
        ['Electricity|전력량', d.power, 'kWh'],
        ['Unmet heat|미공급열', d.unmet, 'kWh'],
        ['Balance error|열수지 잔차', d.error, 'kWh'],
      ],
      columns: [
        ['Hour|시각', 'h'],
        ['Stored|저장량', 'kWh'],
        ['Demand|열부하', 'kW'],
        ['HP output|열출력', 'kW'],
        ['Electrical|전기입력', 'kW'],
        ['COP', '1'],
        ['Source|열원', '°C'],
        ['Unmet|미공급열', 'kW'],
      ],
      rows: d.rows,
    }
  },
} satisfies Study
