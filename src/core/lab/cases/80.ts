import { type Study, type Field } from '../model'
import { tariff, tariffs } from './47'
import { gridFields } from './63'
import { duration } from './76'
import { bank, follow } from './78'
import { wearFields, wear } from './79'
export const prices: Field[] = [...tariffs.slice(-4), ...gridFields.slice(-2)]
export default {
  id: 80,
  name: 'Daily ledger|다일 전력 정산',
  fields: [...bank, ...prices, ...wearFields],
  note: 'Energy rates only. Separate wear estimate. Storage carries across days. No credit for terminal energy.|전력량 요금과 처리 비용을 분리합니다. 날짜 사이에 저장량을 유지하고 종료 저장량은 정산하지 않습니다.',
  solve(p, s) {
    let bought = 0,
      total = 0,
      volume = 0
    const days: number[][] = []
    const rows = follow(p, s).map((h, i) => {
      const buy = Math.max(0, h.grid),
        sell = Math.max(0, Math.min(-h.grid, p.saleCap)),
        cut = Math.max(0, -h.grid - sell)
      const fee = (buy * tariff(p, h.t) - sell * p.salePrice) * duration
      bought += buy * duration
      total += fee
      volume += Math.abs(h.e - h.before)
      if (i % 288 === 0) days.push([days.length + 1, 0, 0, 0, 0, h.before, 0])
      const d = days.at(-1)!
      d[1] += buy * duration
      d[2] += sell * duration
      d[3] += cut * duration
      d[4] += fee
      d[6] = h.e
      return [h.end, buy, sell, cut, h.e, fee, total, buy * p.carbon * duration, wear(p, volume).fade]
    })
    return {
      summary: {
        columns: [
          ['Day|일', '1'],
          ['Import|구매', 'kWh'],
          ['Export|판매', 'kWh'],
          ['Curtailment|제한', 'kWh'],
          ['Bill|순요금', 'KRW'],
          ['Start|시작', 'kWh'],
          ['End|종료', 'kWh'],
        ],
        rows: days,
      },
      metrics: [
        ['Imported|구매량', bought, 'kWh'],
        ['Energy bill|순요금', total, 'KRW'],
        ['Wear cost|처리 비용', wear(p, volume).fee, 'KRW'],
        ['Grid emissions|구매 배출량', bought * p.carbon, 'kgCO₂e'],
      ],
      columns: [
        ['End|종료 시각', 'min'],
        ['Import|구매', 'kW'],
        ['Export|판매', 'kW'],
        ['Limited|제한', 'kW'],
        ['Storage|저장량', 'kWh'],
        ['Bill|요금', 'KRW'],
        ['Cumulative|누적 요금', 'KRW'],
        ['Emissions|배출량', 'kgCO₂e'],
        ['Estimated fade|감소 가정', '%p'],
      ],
      rows,
    }
  },
} satisfies Study
