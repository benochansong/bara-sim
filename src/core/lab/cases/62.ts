import { type Study, type Field, type Values } from '../model'
import { sum } from './61'
export const solarFields: Field[] = [
  ['pvRated', 'DC rating|직류 정격', 'kW', 60, 0, 5000],
  ['sunMax', 'Max irradiance|최대 일사량', 'W/m²', 900, 0, 1400],
  ['sunLength', 'Daylight|일조 시간', 'h', 12, 4, 20],
  ['airC', 'Air temperature|기온', '°C', 24, -50, 60],
  ['riseCell', 'Cell rise at 1 kW/m²|셀 온도 상승', 'K', 30, 0, 70],
  ['tempCoeff', 'Power coefficient|출력 온도계수', '%/K', -0.4, -0.7, 0],
  ['invPct', 'Inverter efficiency|인버터 효율', '%', 96, 1, 100],
  ['acMax', 'AC limit|교류 상한', 'kW', 45, 0, 5000],
]
export function solar(p: Values, t: number) {
  const offset = t + 0.5 - 12
  const sun =
    Math.abs(offset) >= p.sunLength / 2 ? 0 : p.sunMax * Math.cos((Math.PI * offset) / p.sunLength)
  const cell = p.airC + (p.riseCell * sun) / 1000
  const dc = ((p.pvRated * sun) / 1000) * Math.max(0, 1 + (p.tempCoeff / 100) * (cell - 25)),
    possible = (dc * p.invPct) / 100
  const ac = Math.min(p.acMax, possible)
  return { sun, cell, dc, ac, clip: possible - ac }
}
export default {
  id: 62,
  name: 'Solar production|태양광 발전',
  note: 'Synthetic noon-centered irradiance. Hourly midpoint, linear temperature correction, constant inverter efficiency.|정오 중심 가상 일사량. 시간 중간값에 선형 온도 보정과 일정 인버터 효율을 적용합니다.',
  fields: solarFields,
  solve(p) {
    const day = Array.from({ length: 24 }, (_, i) => solar(p, i))
    return {
      metrics: [
        ['AC yield|교류 발전량', sum(day.map((h) => h.ac)), 'kWh'],
        ['DC energy|직류 발전량', sum(day.map((h) => h.dc)), 'kWh'],
        ['Clipped|출력 제한 손실', sum(day.map((h) => h.clip)), 'kWh'],
        ['Peak cell temp|최고 셀 온도', Math.max(...day.map((h) => h.cell)), '°C'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['AC power|교류', 'kW'],
        ['DC power|직류', 'kW'],
        ['Irradiance|일사량', 'W/m²'],
        ['Cell temperature|셀 온도', '°C'],
        ['Clipped|제한 손실', 'kW'],
      ],
      rows: day.map((h, t) => [t + 1, h.ac, h.dc, h.sun, h.cell, h.clip]),
    }
  },
} satisfies Study
