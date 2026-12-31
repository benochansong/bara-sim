import { type Study, type Values, type Field } from '../model'
import { type Sources, example } from '../sources'
import { dispatch, policyFields } from './48'
import { stageFields, schedule } from './55'
import { rig } from './51'
export const baseLoads: Field[] = [
  ['siteBase', 'Continuous load|상시 부하', 'kW', 9, 0, 1000],
  ['shiftKW', 'Shift load|근무 부하', 'kW', 15, 0, 1000],
]
export const siteFields = [...policyFields, ...stageFields.slice(rig.length), ...baseLoads]
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export function demand(p: Values, data: Sources) {
  const water = schedule(p, data.curve ?? example)
  const heat = dispatch(p).after.hours
  return heat.map(({ kw, t, unmet }) => {
    const services = p.siteBase + (t >= 8 && t < 18 ? p.shiftKW : 0)
    return { t, services, heat: kw, water: water[t].kw, load: kw + water[t].kw + services, unmet }
  })
}
export default {
  id: 61,
  name: 'Site demand|사업장 전력부하',
  note: '08–18 shift. Heating (48) and water supply (55) use separate pumps with shared pipe dimensions. Heat shortages are reported separately.|근무 시간 08~18시. 열공급(48)과 급수(55)는 관로 규격을 공유하는 별도 펌프입니다. 미공급열은 별도 표시합니다.',
  fields: siteFields,
  solve(p, data) {
    const day = demand(p, data),
      peak = day.reduce((a, b) => (a.load >= b.load ? a : b))
    return {
      metrics: [
        ['Energy|전력량', sum(day.map((h) => h.load)), 'kWh'],
        ['Peak|피크', peak.load, 'kW'],
        ['Peak hour end|첫 피크 종료', peak.t + 1, 'h'],
        ['Unmet heat|미공급열', sum(day.map((h) => h.unmet)), 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Demand|총수요', 'kW'],
        ['Heating|열공급 전력', 'kW'],
        ['Water supply|급수 전력', 'kW'],
        ['Other loads|기타 부하', 'kW'],
        ['Heat deficit|미공급열', 'kW'],
      ],
      rows: day.map((h) => [h.t + 1, h.load, h.heat, h.water, h.services, h.unmet]),
    }
  },
} satisfies Study
