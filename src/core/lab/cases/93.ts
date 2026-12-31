import { type Study } from '../model'
import { prepared, preparedFields } from './84'
import { frames } from './91'
export default {
  id: 93,
  name: 'Solar and grid|태양광·계통 3D',
  fields: preparedFields,
  note: 'PV used includes battery charging. The switch indicator is orange when isolated, green when connected.|자가사용에는 배터리 충전이 포함됩니다. 계통 표시등은 주황이 분리, 녹색이 연결입니다.',
  solve(p, s) {
    const scene = frames(p, prepared(p, s))
    let pv = 0,
      used = 0,
      sold = 0,
      cut = 0
    const rows = scene.map((h) => {
      const local = h.pv - h.sell - h.cut
      pv += h.pv * h.dt
      used += local * h.dt
      sold += h.sell * h.dt
      cut += h.cut * h.dt
      return [h.end, h.pv, local, h.cut, h.sell, h.buy, h.b.output, +h.offline]
    })
    return {
      scene,
      pair: [1, 2],
      metrics: [
        ['Solar|발전', pv, 'kWh'],
        ['Used|자가사용', used, 'kWh'],
        ['Sold|판매', sold, 'kWh'],
        ['Curtailed|제한', cut, 'kWh'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['PV|발전', 'kW'],
        ['Local|자가사용', 'kW'],
        ['Limited|출력 제한', 'kW'],
        ['Sold|판매', 'kW'],
        ['Bought|구매', 'kW'],
        ['Battery out|배터리 출력', 'kW'],
        ['Outage|정전', '1'],
      ],
      rows,
    }
  },
} satisfies Study
