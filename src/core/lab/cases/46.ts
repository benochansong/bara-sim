import { type Study, ensure, type Values, type Field } from '../model'
import { pumpFields, duty } from './37'
import { tank } from './41'
import { plantFields, storeSize, profile } from './44'
export const circuit: Field[] = [
  ...plantFields,
  ...pumpFields,
  ['drop', 'Loop ΔT|공급 환수차', 'K', 5, 0.1, 50],
]
export function facility(p: Values) {
  const { q, kw } = duty(p),
    size = storeSize(p)
  ensure(
    p.drop <= p.hot - p.cold,
    'Loop drop exceeds storage span|공급 환수차가 축열 온도 폭보다 큽니다',
  )
  return {
    p,
    flow: q,
    limit: (q * p.rho * 4.18 * p.drop) / 1000,
    pump: kw,
    ua: tank(p).ua / 1000,
    size,
    initial: (size * p.fill) / 100,
  }
}
export type Site = ReturnType<typeof facility>
export function hour(site: Site, t: number, E: number, command: number) {
  const { p, size, limit, pump, ua } = site,
    { cop, demand } = profile(p, t + 0.5)
  const temp = p.cold + ((p.hot - p.cold) * E) / size
  const loss = Math.min(E, ua * (temp - p.room))
  const net = E - loss,
    request = Math.min(demand, limit)
  const heat = Math.max(0, Math.min(p.hp, command, size - net + request))
  const delivered = Math.min(request, net + heat),
    next = net + heat - delivered
  const pumpKW = (pump * delivered) / limit,
    hpKW = heat / cop,
    kw = pumpKW + hpKW
  return {
    t,
    heat,
    delivered,
    next,
    loss,
    pumpKW,
    hpKW,
    kw,
    unmet: demand - delivered,
    blocked: demand - request,
    demand,
  }
}
export function operate(site: Site) {
  let E = site.initial,
    on = E < site.size * 0.5,
    unmet = 0,
    electricity = 0
  const hours = Array.from({ length: 24 }, (_, t) => {
    if (E <= site.size * 0.25) on = true
    if (E >= site.size * 0.95) on = false
    const h = hour(site, t, E, on ? site.p.hp : 0)
    E = h.next
    electricity += h.kw
    unmet += h.unmet
    return h
  })
  const balance = hours.reduce((s, h) => s + h.heat - h.delivered - h.loss, site.initial) - E
  ensure(Math.abs(balance) < 1e-7, 'Energy imbalance|열수지 오류')
  return { hours, unmet, electricity, end: E }
}
export default {
  id: 46,
  name: 'Coupled plant|통합 열공급 설비',
  note: 'Hourly coupling · fixed loop temperature drop, on/off circulation at design flow.|시간 단위 연동 · 일정 공급 환수차, 운전 유량에서 순환 시간 비례 소비를 가정합니다.',
  fields: [...circuit],
  solve(p) {
    const site = facility(p),
      d = operate(site)
    return {
      metrics: [
        ['Flow|운전 유량', site.flow, 'L/s'],
        ['Transfer limit|수송 한도', site.limit, 'kW'],
        ['Grid energy|전력량', d.electricity, 'kWh'],
        ['Unmet heat|미공급열', d.unmet, 'kWh'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Total electric|전체 전력', 'kW'],
        ['Heat pump|열펌프 전력', 'kW'],
        ['Circulator|순환펌프 전력', 'kW'],
        ['Delivered|열공급', 'kW'],
        ['Unmet|미공급열', 'kW'],
        ['Flow constraint|배관 제한분', 'kW'],
        ['Stored|저장량', 'kWh'],
        ['Thermal input|가열량', 'kWh'],
        ['Heat loss|손실열', 'kWh'],
      ],
      rows: d.hours.map((h) => [
        h.t + 1,
        h.kw,
        h.hpKW,
        h.pumpKW,
        h.delivered,
        h.unmet,
        h.blocked,
        h.next,
        h.heat,
        h.loss,
      ]),
    }
  },
} satisfies Study
