import { type Study, type Audit } from '../model'
import { sum } from './61'
import { reserveFields, shortage, type Protected } from './67'
import { rmse } from './71'
import { fitLoads } from './72'
import { screen, limits } from './73'
import { replay } from './74'
export default {
  id: 75,
  name: 'Site audit|사업장 운전 검토',
  note: 'One day, hourly means. Recorded load and PV are replayed under a hypothetical outage. The calibration candidate is shown separately. No equipment or tariff certification.|하루 시간평균 자료로 수요와 발전 기록에 가상 정전을 적용합니다. 보정 후보는 따로 표시합니다. 실제 장비 성능과 계약 요금을 보증하지 않습니다.',
  fields: [...reserveFields, ...limits],
  solve(p, data) {
    const { model, record, comparison } = replay(p, data)
    const trial = fitLoads(comparison),
      { events, count } = screen(p, comparison)
    const pair = (
      label: string,
      unit: string,
      read: (a: Protected) => number,
    ): Audit['ledger'][number] => [label, unit, read(model), read(record)]
    const audit: Audit = {
      source:
        (data.meter ? 'Imported records' : 'Synthetic records') +
        ' · ' +
        (data.curve ? 'Imported curve' : 'Example curve') +
        '|' +
        (data.meter ? '외부 전력 기록' : '가상 전력 기록') +
        ' · ' +
        (data.curve ? '외부 성능곡선' : '예제 성능곡선'),
      flags: events.filter((x) => x.flag).map((h) => h.t + 1),
      ledger: [
        pair('Demand|총수요', 'kWh', (a) => sum(a.map((h) => h.load))),
        pair('Solar|태양광', 'kWh', (a) => sum(a.map((h) => h.pv))),
        pair('Import|구매', 'kWh', (a) => sum(a.map((h) => h.buy))),
        pair('Export|판매', 'kWh', (a) => sum(a.map((h) => h.sell))),
        pair('Curtailed|출력 제한', 'kWh', (a) => sum(a.map((h) => h.curtail))),
        pair('Storage change|저장량 변화', 'kWh', (a) => a.at(-1)!.next - a[0].stored),
        pair('Conversion loss|변환 손실', 'kWh', (a) => sum(a.map((h) => h.loss))),
        pair('Priority gap|우선 미공급', 'kWh', shortage),
        pair('Other gap|일반 미공급', 'kWh', (a) => sum(a.map((h) => h.other))),
        pair('Net bill|순요금', 'KRW', (a) => sum(a.map((h) => h.fee))),
        pair('Max balance error|최대 수지 오차', 'kW', (a) =>
          Math.max(...a.map((h) => Math.abs(h.residual))),
        ),
      ],
      checks: [
        ['Holdout RMSE|검증 RMSE', 'kW', trial.before],
        ['Candidate RMSE|보정 후보 RMSE', 'kW', trial.after],
        ['Base fit|상시 부하 후보', 'kW', trial.siteBase],
        ['Shift fit|근무 부하 후보', 'kW', trial.shiftKW],
        ['Unmet heat in model|모델 미공급열', 'kWh', sum(comparison.map((h) => h.unmet))],
      ],
    }
    return {
      audit,
      bus: record,
      pair: [1, 2],
      metrics: [
        ['Demand RMSE|수요 RMSE', rmse(events.map((h) => h.diff)), 'kW'],
        ['PV RMSE|발전 RMSE', rmse(events.map((h) => h.pvDiff)), 'kW'],
        ['Flagged|오차 초과', count, 'h'],
        ['Replay priority gap|재생 우선 미공급', shortage(record), 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Recorded demand|수요 기록', 'kW'],
        ['Model demand|수요 모델', 'kW'],
        ['Recorded PV|발전 기록', 'kW'],
        ['Model PV|발전 모델', 'kW'],
        ['Flag|오차 초과', '1'],
        ['Outage|정전', '1'],
        ['Replay priority gap|재생 우선 미공급', 'kW'],
        ['Model priority gap|모델 우선 미공급', 'kW'],
        ['Replay storage|재생 저장량', 'kWh'],
        ['Model storage|모델 저장량', 'kWh'],
        ['Replay bill|재생 순요금', 'KRW'],
        ['Model bill|모델 순요금', 'KRW'],
      ],
      rows: events.map((h, i) => {
        const a = record[i],
          b = model[i]
        return [
          i + 1,
          h.actual,
          h.load,
          h.pvActual,
          h.pv,
          +h.flag,
          +a.offline,
          a.gap,
          b.gap,
          a.next,
          b.next,
          a.fee,
          b.fee,
        ]
      }),
    }
  },
} satisfies Study
