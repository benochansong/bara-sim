import { type Study, type Values } from '../model'
import type { Sources } from '../sources'
import { sum } from './61'
import { tariff } from './47'
import { protectedDay, reserveFields, shortage } from './67'
import { compareDay } from './71'
export function replay(p: Values, data: Sources) {
  const comparison = compareDay(p, data)
  const day = comparison.map((h) => ({ ...h, price: tariff(p, h.t) }))
  const measured = day.map((h) => ({ ...h, pv: h.pvActual, load: h.actual }))
  const model = protectedDay(p, day),
    record = protectedDay(p, measured)
  return { comparison, model, record, measured }
}
export default {
  id: 74,
  name: 'Record replay|전력 기록 재생',
  note: 'Power balance uses recorded inputs. Both results simulate the same outage and dispatch. Bills are modeled, not meter charges.|전력 수지는 기록 입력 기준입니다. 두 결과 모두 같은 가상 정전과 제어를 적용한 계산값입니다. 요금은 가정 단가로 계산합니다.',
  fields: reserveFields,
  solve(p, data) {
    const { record, model } = replay(p, data)
    return {
      bus: record,
      pair: [1, 2],
      metrics: [
        ['Model priority gap|모델 우선 미공급', shortage(model), 'kWh'],
        ['Record priority gap|기록 우선 미공급', shortage(record), 'kWh'],
        ['Bill difference|기록−모델 순요금', sum(record.map((h, i) => h.fee - model[i].fee)), 'KRW'],
        ['Final storage Δ|종료 저장량 차', record.at(-1)!.next - model.at(-1)!.next, 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Record storage|기록 저장량', 'kWh'],
        ['Model storage|모델 저장량', 'kWh'],
        ['Record priority gap|기록 우선 미공급', 'kW'],
        ['Model priority gap|모델 우선 미공급', 'kW'],
        ['Record net import|기록 순구매', 'kW'],
        ['Model net import|모델 순구매', 'kW'],
        ['Record bill|기록 순요금', 'KRW'],
        ['Model bill|모델 순요금', 'KRW'],
      ],
      rows: record.map((r, i) => {
        const m = model[i]
        return [i + 1, r.next, m.next, r.gap, m.gap, r.buy - r.sell, m.buy - m.sell, r.fee, m.fee]
      }),
    }
  },
} satisfies Study
