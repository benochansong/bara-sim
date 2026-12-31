import { type Study, ensure, type Values, type Field } from '../model'
import { facility, hour, operate, type Site } from './46'
import { account, tariff, tariffs } from './47'
export const policyFields: Field[] = [
  ...tariffs,
  ['penalty', 'Unmet cost|미공급 비용', 'KRW/kWh', 1500, 0, 1e5],
  ['reserve', 'Storage debit|저장 감소 단가', 'KRW/kWh', 100, 0, 10000],
]
type Step = ReturnType<typeof hour>
export function score(site: Site, hours: Step[]) {
  const bill = account(site.p, hours),
    unmet = hours.reduce((a, h) => a + h.unmet, 0)
  const debit = Math.max(0, site.initial - hours.at(-1)!.next)
  return {
    ...bill,
    hours,
    unmet,
    debit,
    score: bill.cost + site.p.penalty * unmet + site.p.reserve * debit,
  }
}
export function dispatch(p: Values) {
  const site = facility(p),
    before = score(site, operate(site).hours)
  const levels = [
    ...new Set([...Array.from({ length: 41 }, (_, i) => (i * site.size) / 40), site.initial]),
  ]
  type Path = { cost: number; hours: Step[] }
  let paths = new Map<number, Path>([[site.initial, { cost: 0, hours: [] }]])
  for (let t = 0; t < 24 && paths.size; t++) {
    const next = new Map<number, Path>()
    for (const [energy, path] of paths) {
      const h0 = hour(site, t, energy, 0)
      const req = Math.min(h0.demand, site.limit)
      for (const target of levels) {
        const command = target - energy + h0.loss + req
        if (command < -1e-9 || (command > p.hp + 1e-9 && target > 0)) continue
        const h = hour(site, t, energy, command)
        if (Math.abs(h.next - target) > 1e-8) continue
        const cost = path.cost + h.kw * tariff(p, t) + h.unmet * p.penalty
        if (cost < (next.get(target)?.cost ?? Infinity))
          next.set(target, { cost, hours: [...path.hours, h] })
      }
    }
    paths = next
  }
  let after = before
  for (const { hours } of paths.values()) {
    const result = score(site, hours)
    if (result.score < after.score) after = result
  }
  const balance =
    after.hours.reduce((s, h) => s + h.heat - h.delivered - h.loss, site.initial) -
    after.hours.at(-1)!.next
  ensure(Math.abs(balance) < 1e-6, 'Energy balance|열수지 오류')
  return { site, before, after, scheduled: after !== before, feasible: paths.size }
}
export default {
  id: 48,
  name: 'Dispatch planning|축열 운전계획',
  note: '40 storage intervals plus initial level · grid path 1 if improved, otherwise baseline 0. Scores include penalties.|저장량 40구간과 초기값 · 개선 시 격자 경로 1, 아니면 기존 운전 0. 평가비용은 가정한 벌점을 포함합니다.',
  fields: [...policyFields],
  solve(p) {
    const { before, after, scheduled, site } = dispatch(p)
    return {
      metrics: [
        ['Baseline score|기준 평가비용', before.score, 'KRW'],
        ['Selected score|선택 평가비용', after.score, 'KRW'],
        ['Electricity bill|전력량 요금', after.cost, 'KRW'],
        ['Unmet|미공급열', after.unmet, 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Selected storage|선택 저장량', 'kWh'],
        ['Baseline storage|기준 저장량', 'kWh'],
        ['Heating|가열량', 'kWh'],
        ['Power|전력', 'kW'],
        ['Delivered|공급열', 'kW'],
        ['Unmet|미공급열', 'kW'],
        ['Tariff|단가', 'KRW/kWh'],
        ['Max storage|최대 저장', 'kWh'],
        ['Grid path|격자 경로', '1'],
      ],
      rows: after.hours.map((h, i) => [
        i + 1,
        h.next,
        before.hours[i].next,
        h.heat,
        h.kw,
        h.delivered,
        h.unmet,
        tariff(p, i),
        site.size,
        +scheduled,
      ]),
    }
  },
} satisfies Study
