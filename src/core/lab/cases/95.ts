import { type Study } from '../model'
import { prepared, preparedFields } from './84'
import { frames } from './91'
export default {
  id: 95,
  name: 'Facility inspection|설비 통합 점검',
  fields: preparedFields,
  note: 'Power not allocated to equipment need not cause a service gap if storage is available. Schematic view only.|전력 배정이 모자라도 저장량이 있으면 공급이 유지될 수 있습니다. 설비는 개념 모형입니다.',
  solve(p, s) {
    const scene = frames(p, prepared(p, s))
    let deficit = 0,
      buffered = 0
    const rows = scene.map((x) => {
      const used = x.served + x.pump + x.hp,
        short = Math.max(0, x.requested - used)
      const ok =
        short > 1e-7 && x.hot.missing < 1e-7 && x.tank.missing < 1e-7 && x.base - x.served < 1e-7
      deficit += short * x.dt
      if (ok) buffered += 5
      return [x.end, x.requested, used, short, +ok, x.tank.served, x.hot.served, x.hot.temp]
    })
    return {
      scene,
      pair: [1, 2],
      metrics: [
        ['Requested peak|요청 피크', Math.max(...rows.map((r) => r[1])), 'kW'],
        ['Served peak|배정 피크', Math.max(...rows.map((r) => r[2])), 'kW'],
        ['Unallocated|미배정', deficit, 'kWh'],
        ['Buffered time|저장 보완', buffered, 'min'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Requested|요청', 'kW'],
        ['Allocated|배정', 'kW'],
        ['Unallocated|미배정', 'kW'],
        ['Buffered|저장 보완', '1'],
        ['Water|물 공급', 'm³'],
        ['Heat|열 공급', 'kWh'],
        ['Temperature|온도', '°C'],
      ],
      rows,
    }
  },
} satisfies Study
