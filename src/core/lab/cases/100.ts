import { type Study, type Result, type ReportTable, type Values } from '../model'
import { type Sources } from '../sources'
import { plant, totals, type Frames } from './83'
import { prepared } from './84'
import { measures, services } from './85'
import { episodes, eventColumns } from './86'
import { frames } from './91'
import { refine } from './96'
import { balances } from './97'
import { reviewFields, assess } from './98'

function table(title: string, columns: Result['columns'], rows: number[][]): ReportTable {
  return {
    title,
    headers: columns.map(([label, u]) =>
      label
        .split('|')
        .map((s) => s + (u === '1' ? '' : ' · ' + u))
        .join('|'),
    ),
    rows,
  }
}
function daily(a: Frames) {
  const rows: number[][] = []
  for (let i = 0; i < a.length; i += 288) {
    const day = a.slice(i, i + 288),
      sum = (fn: (h: Frames[number]) => number) => day.reduce((v, h) => v + fn(h), 0)
    const d = totals(day)
    rows.push([
      i / 288 + 1,
      d.buy,
      sum((h) => h.sell * h.dt),
      sum((h) => h.pv * h.dt),
      sum((h) => h.cut * h.dt),
      sum((h) => h.emissions),
      d.bill,
      d.unserved,
      d.heat,
      d.water,
    ])
  }
  return table(
    'Daily supply|일별 공급',
    [
      ['Day|일', '1'],
      ['Import|구매', 'kWh'],
      ['Export|판매', 'kWh'],
      ['PV|발전', 'kWh'],
      ['Cut|제한', 'kWh'],
      ['Grid emissions|배출량', 'kgCO₂e'],
      ['Net bill|순요금', 'KRW'],
      ...measures.slice(0, 3),
    ],
    rows,
  )
}
export function report(p: Values, s: Sources): Result {
  const a = prepared(p, s),
    before = services(plant(p, s)),
    after = services(a),
    { checks } = assess(p, a),
    events = episodes(a)
  const audit = balances(p, a),
    steps = refine(p, s, a)
  const comparison: ReportTable = {
    title: 'Operating comparison|운전 비교',
    headers: [
      'Indicator|지표',
      'Unit|단위',
      'Normal|기본',
      'Prepared|준비',
      'Prepared − normal|준비 − 기본',
    ],
    rows: measures.map(([k, u], i) => [k, u, before[i], after[i], after[i] - before[i]]),
  }
  const residuals: ReportTable = {
    title: 'Balance residuals|독립 수지 잔차',
    headers: ['System|계통', 'Unit|단위', 'Max absolute|최대 절대값', 'Cumulative|누적'],
    rows: ['AC|교류', 'Battery|배터리', 'Heat|열', 'Water|물'].map((k, i) => [
      k,
      i === 3 ? 'm³' : 'kWh',
      audit.max[i],
      audit.running[i],
    ]),
  }
  const tables = [
    comparison,
    daily(a),
    table('Supply events|공급 중단 구간', eventColumns, events.spans),
    table('Time step study|계산 간격 검토', steps.summary.columns, steps.summary.rows),
    residuals,
  ]
  return {
    tables,
    checks,
    scene: frames(p, a),
    pair: [1, 2],
    metrics: [
      ['Targets exceeded|목표 초과', checks.filter((x) => !x.pass).length, '1'],
      ['Supply gaps|공급 부족 시간', events.minutes, 'min'],
      ['Peak import|수전 피크', after[4], 'kW'],
      ['Energy bill|순요금', after[3], 'KRW'],
    ],
    columns: [
      ['End|종료', 'min'],
      ['Requested|요청', 'kW'],
      ['Allocated|배정', 'kW'],
      ['Grid in|수전', 'kW'],
      ['Grid out|송전', 'kW'],
      ['Solar|태양광', 'kW'],
      ['PV cut|제한', 'kW'],
      ['Battery|배터리', 'kWh'],
      ['Heat|축열', 'kWh'],
      ['Water|저수', 'm³'],
      ['Base gap|전기 부족', 'kWh'],
      ['Heat gap|열 부족', 'kWh'],
      ['Water gap|물 부족', 'm³'],
      ['Outage|정전', '1'],
      ['Bill|요금', 'KRW'],
      ['Heat pump|열펌프', 'kW'],
      ['Pump|급수 펌프', 'kW'],
      ['Charge|충전', 'kW'],
      ['Discharge|방전', 'kW'],
      ['Loss|배터리 손실', 'kWh'],
      ['Thermal loss|손실열', 'kWh'],
      ['Delivery|공급 수량', 'm³'],
    ],
    rows: a.map((h) => [
      h.end,
      h.requested,
      h.served + h.hp + h.pump,
      h.buy,
      h.sell,
      h.pv,
      h.cut,
      h.b.e,
      h.hot.next,
      h.tank.next,
      (h.base - h.served) * h.dt,
      h.hot.missing,
      h.tank.missing,
      +h.offline,
      h.fee,
      h.hp,
      h.pump,
      h.b.charge,
      h.b.discharge,
      h.b.loss,
      h.hot.loss,
      h.tank.served,
    ]),
  }
}
export default {
  id: 100,
  name: 'Facility report|통합 설비 보고서',
  fields: reviewFields,
  note: 'Prepared operation · 5 min input means, one known outage, fixed battery capacity, ideal power sharing and assumed tariffs. Targets are user settings. Schematic geometry. No field certification.|준비 운전 · 5분 평균 입력, 예고된 단일 정전, 고정 배터리 용량, 이상적인 전력 배분 및 가상 단가를 사용합니다. 목표는 사용자 설정이며 3D는 개념 모형입니다. 현장 인증 용도가 아닙니다.',
  solve: report,
} satisfies Study
