import { type Study } from '../model'
import { prepared, preparedFields } from './84'
import { frames } from './91'
export default {
  id: 92,
  name: 'Equipment duty|펌프 운전 3D',
  fields: preparedFields,
  note: 'Lit connections show positive interval power. Active duration counts whole five-minute intervals.|밝은 연결부는 구간 전력 사용을 나타냅니다. 가동 시간은 전력을 사용한 5분 구간의 합입니다.',
  solve(p, s) {
    const scene = frames(p, prepared(p, s))
    let heat = 0,
      pump = 0
    const rows = scene.map((x) => {
      heat += x.hp * x.dt
      pump += x.pump * x.dt
      return [x.end, x.hp, x.pump, x.tank.pumped, x.hot.heat, heat, pump]
    })
    return {
      scene,
      pair: [1, 2],
      metrics: [
        ['Heat pump|열펌프', heat, 'kWh'],
        ['Supply pump|급수 펌프', pump, 'kWh'],
        ['Heat active|가열 구간', scene.filter((x) => x.hp > 1e-8).length * 5, 'min'],
        ['Water active|급수 구간', scene.filter((x) => x.pump > 1e-8).length * 5, 'min'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Heat pump|열펌프', 'kW'],
        ['Supply pump|급수 펌프', 'kW'],
        ['Pumped|양수', 'm³'],
        ['Heat|가열', 'kWh'],
        ['Total heat pump|누적 열펌프', 'kWh'],
        ['Total pump|누적 급수', 'kWh'],
      ],
      rows,
    }
  },
} satisfies Study
