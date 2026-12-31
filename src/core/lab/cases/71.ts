import { type Study, type Values } from '../model'
import { type Sources, demoMeter } from '../sources'
import { siteFields, demand, sum } from './61'
import { solarFields, solar } from './62'
export const compareFields = [...siteFields, ...solarFields]
export const rmse = (a: number[]) => Math.sqrt(sum(a.map((v) => v * v)) / a.length)
export function compareDay(p: Values, data: Sources) {
  const meter = data.meter ?? demoMeter
  return demand(p, data).map((h) => {
    const [, actual, pvActual] = meter[h.t],
      pv = solar(p, h.t).ac
    return { ...h, pv, actual, pvActual, diff: h.load - actual, pvDiff: pv - pvActual }
  })
}
export default {
  id: 71,
  name: 'Meter records|전력 기록 대조',
  note: 'Hourly gross demand before PV and storage. Errors = model minus record. Example data are synthetic.|태양광과 저장량을 차감하기 전 시간평균 총수요입니다. 오차는 모델에서 기록을 뺀 값입니다. 예제는 가상 자료입니다.',
  fields: compareFields,
  solve(p, data) {
    const a = compareDay(p, data),
      load = a.map((h) => h.diff),
      pv = a.map((h) => h.pvDiff)
    return {
      pair: [1, 2],
      metrics: [
        ['Load RMSE|부하 RMSE', rmse(load), 'kW'],
        ['Load bias sum|부하 편차 합', sum(load), 'kWh'],
        ['PV RMSE|발전 RMSE', rmse(pv), 'kW'],
        ['PV bias sum|발전 편차 합', sum(pv), 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Model demand|수요 모델', 'kW'],
        ['Load record|수요 기록', 'kW'],
        ['Load error|수요 오차', 'kW'],
        ['Model PV|발전 모델', 'kW'],
        ['PV record|발전 기록', 'kW'],
        ['PV error|발전 오차', 'kW'],
      ],
      rows: a.map((h) => [h.t + 1, h.load, h.actual, h.diff, h.pv, h.pvActual, h.pvDiff]),
    }
  },
} satisfies Study
