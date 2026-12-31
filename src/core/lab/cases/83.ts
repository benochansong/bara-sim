import { type Study, type Field, type Values, ensure, type Result } from '../model'
import type { Sources } from '../sources'
import { tariff } from './47'
import { timeline, type Tick, duration } from './76'
import { bank, converter } from './78'
import { prices } from './80'
import { thermal, heating } from './81'
import { reservoir, supply } from './82'
export const coupled: Field[] = [
  ...heating,
  ...supply,
  ...bank,
  ...prices,
  ['gridLimit', 'Import cap|수전 상한', 'kW', 45, 0, 5000],
  ['eventStart', 'Outage from midnight|정전 시작', 'min', 1020, 0, 10080],
  ['eventLength', 'Outage duration|정전 지속', 'min', 300, 0, 10080],
  ['waterFirst', 'Water first (0/1)|급수 우선 (0/1)', '1', 0, 0, 1],
]
export type Strategy = (time: number) => { heat: number; water: number; hold: boolean }
export function plant(p: Values, s: Sources, policy?: Strategy, series = timeline(p, s), sub = 1) {
  ensure([0, 1].includes(p.waterFirst), 'Use 0 or 1 for priority|우선순위는 0 또는 1입니다')
  ensure(
    p.eventStart % 5 === 0 &&
      p.eventLength % 5 === 0 &&
      p.eventStart + p.eventLength <= series.length * 5,
    'Specify an outage within the record in 5 min increments|자료 안에서 5분 단위로 정전을 지정하세요',
  )
  const h = thermal(p),
    w = reservoir(p, s),
    battery = converter(p),
    dt = duration / sub
  let E = h.initial,
    V = w.initial
  function step(tick: Tick, end: number) {
    const { base, pv } = tick,
      start = end - 5 / sub,
      t = ((end - 2.5 / sub) % 1440) / 60
    const offline = start >= p.eventStart - 1e-8 && start < p.eventStart + p.eventLength - 1e-8
    const settings = policy?.(start)
    const heat = h.plan(E, t, settings?.heat ?? p.heatSet, dt),
      water = w.plan(V, t, settings?.water ?? p.waterSet, dt)
    const requested = base + heat.required + water.required,
      net = requested - pv
    const cap = offline ? 0 : p.gridLimit
    const target = settings?.hold ? cap : Math.min(cap, p.targetKW)
    const b = battery(net, net < 0 ? net : Math.max(0, net - target), dt)
    const buy = Math.min(cap, Math.max(0, b.grid)),
      sell = offline ? 0 : Math.min(p.saleCap, Math.max(0, -b.grid)),
      cut = Math.max(0, -b.grid - sell)
    const avail = Math.max(0, pv + b.output + buy - sell - cut),
      served = Math.min(base, avail),
      rest = avail - served
    const hp = Math.min(heat.required, Math.max(0, rest - (p.waterFirst ? water.required : 0)))
    const pump = Math.min(water.required, Math.max(0, rest - hp))
    const hot = heat.deliver(hp),
      tank = water.deliver(pump)
    const error = pv + b.output + buy - served - hp - pump - sell - cut
    ensure(
      Math.abs(error) < 1e-6 &&
        Math.abs(E + hot.heat - hot.loss - hot.served - hot.next) < 1e-6 &&
        Math.abs(V + tank.pumped - tank.served - tank.next) < 1e-6,
      'Coupled balance failed|연동 수지 오류',
    )
    E = hot.next
    V = tank.next
    return {
      emissions: buy * dt * p.carbon,
      end,
      dt,
      offline,
      base,
      pv,
      requested,
      served,
      buy,
      sell,
      cut,
      hp,
      pump,
      hot,
      tank,
      b,
      fee: (buy * tariff(p, t) - sell * p.salePrice) * dt,
      error,
    }
  }
  return series.flatMap((tick) =>
    Array.from({ length: sub }, (_, j) => step(tick, tick.end - 5 + (5 * (j + 1)) / sub)),
  )
}
export type Frames = ReturnType<typeof plant>
export function totals(a: Frames) {
  let unserved = 0,
    heat = 0,
    water = 0,
    bill = 0,
    buy = 0,
    throughput = 0,
    peak = 0
  for (const x of a) {
    unserved += (x.base - x.served) * x.dt
    heat += x.hot.missing
    water += x.tank.missing
    bill += x.fee
    buy += x.buy * x.dt
    throughput += Math.abs(x.b.e - x.b.before)
    peak = Math.max(peak, x.buy)
  }
  return { unserved, heat, water, bill, buy, throughput, peak }
}
export function resultFor(a: Frames): Result {
  const v = totals(a)
  return {
    metrics: [
      ['Base gap|기초 미공급', v.unserved, 'kWh'],
      ['Heat gap|열 부족', v.heat, 'kWh'],
      ['Water gap|급수 부족', v.water, 'm³'],
      ['Energy bill|순요금', v.bill, 'KRW'],
    ],
    columns: [
      ['End|종료 시각', 'min'],
      ['Import|수전', 'kW'],
      ['PV|발전', 'kW'],
      ['Base gap|기초 부족', 'kW'],
      ['Heating|가열 전력', 'kW'],
      ['Pump|펌프', 'kW'],
      ['Battery|배터리', 'kWh'],
      ['Heat|축열', 'kWh'],
      ['Water|저수', 'm³'],
      ['Heat gap|열 부족', 'kWh'],
      ['Water gap|급수 부족', 'm³'],
      ['Export|판매', 'kW'],
      ['Emissions|배출량', 'kgCO₂e'],
    ],
    rows: a.map((x) => [
      x.end,
      x.buy,
      x.pv,
      x.base - x.served,
      x.hp,
      x.pump,
      x.b.e,
      x.hot.next,
      x.tank.next,
      x.hot.missing,
      x.tank.missing,
      x.sell,
      x.emissions,
    ]),
  }
}
export default {
  id: 83,
  name: 'Supply coupling|전력·열·급수 연동',
  fields: coupled,
  note: 'Base demand first, then heat (0) or water (1). One contiguous outage, ideal AC bus and average equipment outputs.|기초 수요 우선 후 열(0) 또는 급수(1)를 먼저 공급합니다. 연속 정전 한 번과 이상적인 교류 수지를 가정합니다.',
  solve(p, s) {
    return resultFor(plant(p, s))
  },
} satisfies Study
