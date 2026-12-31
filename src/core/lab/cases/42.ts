import { type Study, grid, ensure, type Field } from '../model'
import storage, { tank, capacity } from './41'
export const inlet: Field[] = [
  ['draw', 'Draw rate|출수 유량', 'L/min', 4, 0, 500],
  ['feed', 'Inlet|보충수', '°C', 12, 1, 90],
]
export default {
  id: 42,
  name: 'Mixed tank|완전혼합 축열조',
  note: 'Perfect mixing · equal inflow and outflow, fixed water properties.|완전혼합 · 유입량과 유출량은 같고 물성은 일정합니다.',
  fields: [
    ...storage.fields,
    ...inlet,
    ['heater', 'Heat input|가열 출력', 'kW', 2.5, 0, 500],
    ['hours', 'Duration|계산 시간', 'h', 12, 0.05, 168],
  ],
  solve(p) {
    const c = capacity(p),
      ua = tank(p).ua / 1000,
      f = (p.draw * 4180) / 60000,
      G = ua + f
    const equilibrium = (p.heater + ua * p.room + f * p.feed) / G
    const rows = grid(240, (u) => {
      const t = u * p.hours,
        z = -Math.expm1((-t * G) / c),
        water = p.water + (equilibrium - p.water) * z
      const integral = equilibrium * t + ((p.water - equilibrium) * z * c) / G
      ensure(water >= 0 && water < 100, 'Outside liquid model range|액상 모델 온도 범위 이탈')
      return [t, water, ua * (integral - p.room * t), f * (integral - p.feed * t), c * (water - p.water)]
    })
    const [, end, loss, supply, stored] = rows.at(-1)!,
      err = p.heater * p.hours - loss - supply - stored
    ensure(Math.abs(err) < 1e-7, 'Energy imbalance|열수지 오류')
    return {
      metrics: [
        ['Final water|최종 수온', end, '°C'],
        ['Loss|열손실', loss, 'kWh'],
        ['Net delivery|순 공급열', supply, 'kWh'],
        ['Residual|열수지 잔차', err, 'kWh'],
      ],
      columns: [
        ['Time|시간', 'h'],
        ['Water|수온', '°C'],
        ['Loss|열손실', 'kWh'],
        ['Net delivery|순 공급열', 'kWh'],
        ['Stored change|축열 변화', 'kWh'],
      ],
      rows,
    }
  },
} satisfies Study
