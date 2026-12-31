import { type Study, type Values } from '../model'
import { type Frames } from './83'
import { prepared, preparedFields } from './84'
import { storeSize } from './44'
export function frames(p: Values, a: Frames) {
  const size = storeSize(p)
  return a.map((h) => ({
    ...h,
    heatPct: (100 * h.hot.next) / size,
    waterPct: (100 * h.tank.next) / p.waterSize,
    soc: p.packKWh ? (100 * h.b.e) / p.packKWh : 0,
  }))
}
export type SceneFrame = ReturnType<typeof frames>[number]
export default {
  id: 91,
  name: 'Storage yard|저장 설비 3D',
  fields: preparedFields,
  note: 'Schematic geometry. Orange is usable heat, blue is water volume and green is nominal battery SOC. Zero pack maps to zero.|개념 모형입니다. 주황은 가용 축열률, 파랑은 저수율, 녹색은 정격 충전율입니다. 배터리 미설치 시 0입니다.',
  solve(p, s) {
    const scene = frames(p, prepared(p, s)),
      low = (key: 'soc' | 'waterPct' | 'heatPct') => Math.min(...scene.map((x) => x[key]))
    return {
      scene,
      metrics: [
        ['Min water|최저 저수율', low('waterPct'), '%'],
        ['Min heat|최저 축열률', low('heatPct'), '%'],
        ['Min SOC|최저 충전율', low('soc'), '%'],
        ['Max water|최고 저수율', Math.max(...scene.map((x) => x.waterPct)), '%'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Water|저수율', '%'],
        ['Heat|축열률', '%'],
        ['SOC|충전율', '%'],
        ['Temperature|온도', '°C'],
      ],
      rows: scene.map((x) => [x.end, x.waterPct, x.heatPct, x.soc, x.hot.temp]),
    }
  },
} satisfies Study
