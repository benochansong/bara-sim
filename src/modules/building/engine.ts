import type { Item, Project } from '../../core/project/model'
import type { Runtime } from '../../core/simulation/Runtime'
import { rooms, walls, has, ducts, strategies, type Unit, type Climate } from './catalog'
import {
  ach,
  clamp,
  duct,
  energy,
  exchanger,
  heat,
  humidity,
  mix,
  psychro,
  relative,
  tower,
  uValue,
  waterHeat,
} from './calculations'
import { paint } from './view'
export type Element = Item & { building: Unit }
export const zone = (o: Item): o is Element => !!o.building && has(rooms, o.kind)
export const dimensions = (o: Item) => {
  const [w, h, d] = o.scale
  return { area: w * d, volume: w * h * d, surface: 2 * h * (w + d) + 2 * w * d }
}
type Data = Record<string, number>
type Nodes = Runtime['nodes']
export function weather(c: Climate, time: number) {
  const hour = (c.hour + time / 3600) % 24,
    record = c.weather.findLast((a) => a[0] <= hour) ?? c.weather.at(-1)
  const day = c.daily ? Math.cos(((hour - 15) * Math.PI) / 12) : 0
  const t = record?.[1] ?? clamp(c.outdoor + day * 5, -50, 60),
    rh = record?.[2] ?? c.rh,
    solar = record?.[3] ?? c.solar * (c.daily ? Math.max(0, Math.cos(((hour - 12) * Math.PI) / 12)) : 1)
  return { hour, t, rh, w: humidity(t, rh, c.pressure), solar, wet: psychro(t, rh, c.pressure).wet }
}
function init(b: Unit, p: number) {
  return { temp: b.initial, w: humidity(b.initial, b.rh, p), co2: 420, kwh: 0, it: 0 }
}
export function network(items: Element[], source: string, flow: number) {
  const links = new Map<string, Element[]>(),
    data = new Map<string, Data>()
  for (const x of items)
    if (has(ducts, x.kind)) {
      const key = x.building.from
      links.set(key, [...(links.get(key) ?? []), x])
    }
  function visit(id: string, q: number, depth: number): number {
    if (depth > 64) throw Error('Duct loop')
    const branch = links.get(id) ?? []
    let pressure = 0
    for (const o of branch) {
      if (data.has(o.id)) throw Error('Duct loop')
      const v = q / branch.length,
        [l, h, w] = o.scale,
        d = duct(v, w, h, l, o.kind === 'Circular Duct', o.kind.includes('Elbow') ? 0.8 : 0.15)
      data.set(o.id, { 'Air m³/s': v, 'Velocity m/s': d.speed, 'Drop Pa': d.drop, 'Dh m': d.d })
      pressure = Math.max(pressure, d.drop + visit(o.id, v, depth + 1))
    }
    return pressure
  }
  return { drop: visit(source, flow, 0), data }
}
export class BuildingEngine {
  states = new Map<string, ReturnType<typeof init>>()
  values = new Map<string, Data>()
  time = 0
  acc = 0
  total = 0
  it = 0
  usage = 0
  error = ''
  alarms: string[] = []
  hourly = new Map<number, number>()
  summary: Data = {}
  step(p: Project, dt: number, rt?: Runtime) {
    if (!p.objects.some((o) => o.building) || this.error) return
    this.acc += dt * p.climate.rate
    try {
      while (this.acc >= 5) {
        this.solve(p, 5, rt)
        this.acc -= 5
      }
    } catch (e) {
      this.error = (e as Error).message
    }
  }
  solve(p: Project, dt: number, rt?: Runtime) {
    const c = p.climate,
      out = weather(c, this.time),
      zones = p.objects.filter(zone),
      index = new Map(p.objects.map((x) => [x.id, x])),
      groups = new Map<string, Element[]>()
    this.alarms = []
    this.values.clear()
    for (const o of p.objects)
      if (o.building && !zone(o as Item)) {
        const k = o.building.zone
        groups.set(k, [...(groups.get(k) ?? []), o as Element])
      }
    for (const o of zones)
      if (!this.states.has(o.id)) this.states.set(o.id, init(o.building, c.pressure))
    const between = new Map<string, number>()
    for (const o of zones) {
      const id = o.building.adjacent
      if (id && this.states.has(id) && index.has(id)) {
        const q = o.building.coupling * (this.states.get(id)!.temp - this.states.get(o.id)!.temp)
        between.set(id, (between.get(id) ?? 0) - q)
        between.set(o.id, (between.get(o.id) ?? 0) + q)
      }
    }
    let power = 0,
      itTotal = 0,
      cooling = 0,
      heating = 0,
      auxTotal = 0
    for (const o of zones) {
      const b = o.building,
        s = this.states.get(o.id)!,
        { area, volume, surface } = dimensions(o),
        items = groups.get(o.id) ?? [],
        t = s.temp
      if (volume < 0.01) throw Error('Volume < 0.01 m³')
      const shell = items.filter(
        (x) =>
          has(walls, x.kind) &&
          !['Interior Wall', 'Beam', 'Column', 'Stair', 'Partition'].includes(x.kind),
      )
      let ua = 0,
        remaining = surface
      for (const a of shell) {
        const [w, h] = [...a.scale].sort((x, y) => y - x),
          u = uValue(a.building.layers),
          size = Math.min(remaining, w * h)
        ua += size * u
        remaining -= size
        this.values.set(a.id, { 'U W/m²K': u, 'Envelope W': heat(u, size, out.t - t) })
      }
      ua += remaining * uValue(b.layers)
      let flow = b.vent / 3600 + (b.infiltration * volume) / 3600,
        fan = 0,
        aux = 0,
        it = 0,
        coolMax = 0,
        heatMax = 0,
        latent = 0,
        water = 0
      const plants: { id: string; cap: number; cop: number; heat: boolean }[] = [],
        racks: Element[] = []
      for (const a of items) {
        const d = a.building,
          k = a.kind,
          on =
            d.mode !== 'Off' &&
            a.equipment.enabled &&
            !p.control.emergency &&
            !rt?.electrical.stopLatch &&
            d.fault === 'None' &&
            (!d.schedule || (out.hour >= d.start && out.hour < d.end))
        if (d.fault !== 'None') this.alarms.push(a.name + ' · ' + d.fault)
        if (has(walls, k) || has(ducts, k)) continue
        const row: Data = { On: +on }
        this.values.set(a.id, row)
        if (!on) continue
        const pipe = index.get(d.pipe),
          m = pipe?.line
            ? Math.abs(rt?.fluid.values(pipe as import('../fluid/design').Part)['Flow L/s'] ?? 0)
            : d.water
        if (['Server Rack', 'Server', 'Network Rack'].includes(k)) {
          it += d.power
          racks.push(a)
          row['IT kW'] = d.power
          continue
        }
        if (
          ['UPS', 'Power Distribution Unit', 'Coolant Distribution Unit'].includes(k) ||
          (k.includes('Pump') && k !== 'Heat Pump')
        ) {
          aux += d.power
          row['Aux kW'] = d.power
          continue
        }
        if (k === 'Drainage Pipe' || k === 'Water Supply Pipe') {
          row['Water L/s'] = m
          if (k === 'Water Supply Pipe') water += m
          continue
        }
        if (k === 'Cooling Tower') {
          const a = tower(d.inlet, d.outlet, out.wet)
          Object.assign(row, {
            'Range K': a.range,
            'Approach K': a.approach,
            'Wet °C': out.wet,
            'Cold °C': a.cold,
            'Rejected W': waterHeat(m, a.range),
          })
          fan += d.power * (d.fan / 100) ** 3
          continue
        }
        if (k === 'Heat Exchanger') {
          if (m > 0) {
            const h = exchanger(d.inlet, d.outlet, m, d.coldFlow, d.ua, d.parallel)
            Object.assign(row, {
              'Heat W': h.q,
              'Cold °C': h.cold,
              'Hot °C': h.hot,
              'LMTD K': h.lmtd,
              ε: h.eff,
            })
          }
          continue
        }
        const ahu = [
          'Air Handling Unit',
          'Fan Coil Unit',
          'Fresh Air Unit',
          'Heat Recovery Ventilator',
        ].includes(k)
        let cap = d.power,
          hot = d.mode === 'Heat' || (d.mode === 'Auto' && t < b.setpoint),
          cop = d.cop
        if (ahu || k.includes('Fan')) {
          const q = (d.flow * d.fan) / 360000,
            portion = ahu ? d.fresh / 100 : 1,
            mixed = mix(t, s.w, out.t, out.w, portion),
            net = network(items, a.id, q)
          for (const [id, v] of net.data) this.values.set(id, v)
          const watts = (q * (d.filter + net.drop + 80)) / 0.65
          fan += watts / 1000
          flow += q * portion
          const supply = hot ? Math.max(d.supply, b.setpoint + 5) : d.supply
          cap = Math.min(cap, Math.max(0, 1.2 * 1.006 * q * (hot ? supply - mixed.t : mixed.t - supply)))
          if (d.humidity) {
            const target = humidity(b.setpoint, b.targetRH, c.pressure)
            const rate = clamp((target - s.w) * 1.2 * q, -cap / 2501, cap / 2501)
            latent += rate
            cap -= Math.abs(rate) * 2501
            aux += (Math.abs(rate) * 2501) / cop
          }
          Object.assign(row, {
            'Mixed °C': mixed.t,
            'Mixed RH %': relative(mixed.t, mixed.w, c.pressure),
            'Air m³/s': q,
            'Supply °C': supply,
            'Fan W': watts,
            'Pressure Pa': d.filter + net.drop + 80,
          })
          if (!ahu || k === 'Heat Recovery Ventilator') continue
        } else if (k.includes('Boiler') || k.includes('Chiller')) {
          hot = k.includes('Boiler')
          cap = Math.min(cap, waterHeat(m, Math.abs(d.inlet - d.outlet)) / 1000)
          if (hot) cop = d.eff
          Object.assign(row, { 'Water kg/s': m, 'Water ΔT K': Math.abs(d.inlet - d.outlet) })
        } else if (k === 'Heat Pump') {
          cop = Math.max(1, d.cop - 0.04 * Math.abs(d.source - b.setpoint))
        } else if (
          ['CRAC Unit', 'CRAH Unit', 'In-Row Cooling Unit', 'Liquid Cooling Loop'].includes(k)
        ) {
          hot = false
          cop *= [1, 1.08, 1.15, 1.25, 1.3][strategies.indexOf(c.strategy)]
          if (k === 'Liquid Cooling Loop')
            cap = Math.min(cap, waterHeat(m, Math.abs(d.inlet - d.outlet)) / 1000)
        } else if (!['Air Conditioner', 'Radiator', 'Heating Coil', 'Underfloor Heating'].includes(k))
          continue
        if (hot) heatMax += cap
        else coolMax += cap
        plants.push({ id: a.id, cap, cop, heat: hot })
      }
      const sensible = 1.2 * 1006 * flow * (1 - b.recovery / 100),
        g = ua + sensible,
        solar = b.glazing * out.solar * 0.55,
        internal = b.people * 80 + b.gain + b.lights + 1000 * (it + aux),
        inter = between.get(o.id) ?? 0
      const passive = g * (out.t - t) + solar + internal + inter,
        capacity = volume * 1.2 * 1006 + area * b.mass
      const demand = ((b.setpoint - t) * capacity) / 300 - passive,
        load = clamp(demand / 1000, -coolMax, heatMax)
      let electric = 0
      for (const a of plants) {
        const amount =
          a.heat === load > 0 ? (Math.abs(load) * a.cap) / ((a.heat ? heatMax : coolMax) || 1) : 0
        const power = amount / a.cop
        electric += power
        Object.assign(this.values.get(a.id)!, {
          'Capacity kW': a.cap,
          'Output kW': amount,
          'Input kW': power,
          'Load %': (100 * amount) / (a.cap || 1),
          'COP / η': a.cop,
          'Source kW': a.heat ? amount - power : amount + power,
        })
      }
      const net = passive + load * 1000
      s.temp += (net * dt) / (capacity + dt * g)
      if (!Number.isFinite(s.temp) || s.temp < -50 || s.temp > 60) throw Error(o.name + ' · −50 … 60 °C')
      s.w = clamp(
        (s.w * volume + dt * (flow * out.w + (latent + b.people * 0.000012) / 1.2)) /
          (volume + dt * flow),
        0,
        humidity(s.temp, 100, c.pressure),
      )
      s.co2 = (s.co2 * volume + dt * (flow * 420 + b.people * 5)) / (volume + dt * flow)
      const kw = electric + fan + it + aux + (b.gain + b.lights) / 1000
      s.kwh += energy(kw, dt / 3600)
      s.it += energy(it, dt / 3600)
      power += kw
      itTotal += it
      cooling += Math.max(0, -load)
      heating += Math.max(0, load)
      auxTotal += fan + aux
      this.usage += water * dt
      const rh = relative(s.temp, s.w, c.pressure)
      if (s.temp > 35 || s.temp < 5 || s.co2 > 1500) this.alarms.push(o.name + ' · T / CO₂')
      this.values.set(o.id, {
        'Indoor °C': s.temp,
        'RH %': rh,
        'CO₂ ppm': s.co2,
        ACH: ach(flow, volume),
        'Air m³/s': flow,
        'Envelope W': ua * (out.t - t),
        'Solar W': solar,
        'Adjacent W': inter,
        'Load W': passive,
        'Net W': net,
        'Cooling kW': Math.max(0, -load),
        'Heating kW': Math.max(0, load),
        'Available cooling kW': coolMax,
        'HVAC kW': electric,
        'Fan kW': fan,
        'IT kW': it,
        'Zone kW': kw,
        'Zone kWh': s.kwh,
        'Ventilation W': sensible * (out.t - t),
      })
      for (const a of racks)
        this.values.get(a.id)!['Rack °C ≈'] =
          s.temp + a.building.power / Math.max(0.1, (1.2072 * a.building.flow) / 3600)
    }
    this.total += energy(power, dt / 3600)
    this.it += energy(itTotal, dt / 3600)
    const hour = Math.floor(this.time / 3600)
    this.hourly.set(hour, (this.hourly.get(hour) ?? 0) + (power * dt) / 3600)
    this.time += dt
    this.summary = {
      'Building h': this.time / 3600,
      'Outdoor °C': out.t,
      'Facility kW': power,
      'IT total kW': itTotal,
      'Facility kWh': this.total,
      'IT kWh': this.it,
      'Cooling total kW': cooling,
      'Heating total kW': heating,
      'Aux + fans kW': auxTotal,
      'Water L': this.usage,
      'Cost ≈': this.total * c.price,
      'CO₂ kg ≈': this.total * c.carbon,
      ...(itTotal ? { 'Power ratio': power / itTotal } : {}),
      ...(this.it ? { PUE: this.total / this.it } : {}),
    }
  }
  sample(id: string) {
    return { ...this.values.get(id), ...this.summary }
  }
  render(p: Project, nodes: Nodes) {
    for (const a of p.objects)
      if (a.building)
        paint(a as Element, nodes.get(a.id), this.values.get(a.id), p.climate.view, this.time)
  }
  restore(objects: Item[], nodes: Nodes) {
    for (const o of objects)
      if (o.building) paint(o as Element, nodes.get(o.id), undefined, 'Architecture', 0)
  }
}
