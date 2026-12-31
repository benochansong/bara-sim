import { type Study, type Values, type Field } from '../model'
import { type Sources, demoSeries } from '../sources'
export const scales: Field[] = [
  ['baseScale', 'Base demand scale|기초 수요 배율', '%', 100, 0, 300],
  ['sunScale', 'PV scale|발전 배율', '%', 100, 0, 300],
]
export const duration = 1 / 12
export function timeline(p: Values, s: Sources) {
  return (s.intervals ?? demoSeries).map(([end, x, y]) => ({
    end,
    t: ((end - 2.5) % 1440) / 60,
    base: (x * p.baseScale) / 100,
    pv: (y * p.sunScale) / 100,
  }))
}
export type Tick = ReturnType<typeof timeline>[number]
export default {
  id: 76,
  name: 'Interval records|다일 전력 기록',
  fields: scales,
  note: 'Five-minute means from midnight. Base demand excludes heating and water pumps. File covers 1–7 full days.|자정부터 5분 평균값을 사용합니다. 기초 수요는 열·급수 설비를 제외합니다. 1~7일 단위 파일입니다.',
  solve(p, s) {
    let load = 0,
      sun = 0
    const rows = timeline(p, s).map(({ end, base, pv }) => {
      load += base * duration
      sun += pv * duration
      return [end, base, pv, base - pv, load, sun]
    })
    return {
      pair: [1, 2],
      metrics: [
        ['Days|일수', rows.length / 288, 'd'],
        ['Demand|기초 수요', load, 'kWh'],
        ['Solar|태양광', sun, 'kWh'],
        ['Net demand|순수요', load - sun, 'kWh'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Demand|기초 수요', 'kW'],
        ['PV|태양광', 'kW'],
        ['Net|순수요', 'kW'],
        ['Cumulative demand|누적 수요', 'kWh'],
        ['Cumulative PV|누적 발전', 'kWh'],
      ],
      rows,
    }
  },
} satisfies Study
