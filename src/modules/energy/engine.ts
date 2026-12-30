import { Box3, Vector3, type Object3D } from 'three'
import type { Item, Project } from '../../core/project/model'
import type { Runtime } from '../../core/simulation/Runtime'
import { branch, clamp, dispatch, hydroKW, pv, shade, storage, sun, turbine, type Store } from './models'
import { dcFlow, topology } from './flow'
import { price, financial } from './finance'
import { animate } from './view'
type Row = Record<string, number>
type Input = Partial<Record<'EV' | 'Aviation' | 'Building' | 'Factory', number>>
const priority = ['Critical', 'Essential', 'Flexible', 'Deferrable']
export class EnergyEngine {
  time = 0
  generation = 0
  renewable = 0
  consumed = 0
  bought = 0
  sold = 0
  lost = 0
  unmet = 0
  dumped = 0
  local = 0
  green = 0
  purchase = 0
  revenue = 0
  avoided = 0
  direct = 0
  peak = 0
  factoryKWh = 0
  peakBuy = 0
  history: number[][] = []
  months = Array<number>(12).fill(0)
  daily = Array<number>(365).fill(0)
  stores = new Map<string, Store>()
  water = new Map<string, number>()
  values = new Map<string, Row>()
  summary: Row = {}
  warnings = new Set<string>()
  supply: Input = {}
  inputs: Input = {}
  step(p: Project, dt: number, rt: Runtime) {
    if (!p.objects.some((o) => o.power)) return
    const a = rt.aviation,
      t = rt.transport,
      f = rt.factory.energy
    const data = {
      EV: t.grid,
      Aviation: a.grid + a.terminal,
      Building: (rt.building.summary['Facility kW'] ?? 0) + (rt.unified?.pumpKW ?? 0),
      Factory: (Math.max(0, f - this.factoryKWh) * 3600) / dt + (rt.unified?.robotKW ?? 0),
    }
    this.factoryKWh = f
    const coupled = p.objects.some((o) => o.power?.role === 'Load' && o.power.source !== 'Profile')
    this.solve(p, (dt * (coupled ? 1 : p.grid.speed)) / 3600, data)
    if (this.supply.EV !== undefined && t.grid > 0) {
      const cut = clamp(1 - this.supply.EV / t.grid)
      for (const adj of t.adjustments) adj(cut)
      t.grid *= 1 - cut
    }
    if (this.supply.Aviation !== undefined) {
      const missed = Math.max(0, data.Aviation - this.supply.Aviation),
        cut = a.grid ? clamp(missed / a.grid) : 0
      for (const adj of a.adjustments) adj(cut)
      a.grid *= 1 - cut
      a.energy -= (missed * dt) / 3600
      if (missed > 0.00001)
        for (const s of a.states.values())
          if (['Parked', 'Boarding', 'Pre-flight'].includes(s.phase)) {
            s.fault = 'Port power deficit'
            s.phase = 'Unavailable'
            for (const ids of a.slots.values()) ids.delete(s.o.id)
          }
    }
    this.summary['Factory units'] = rt.factory.output
    if (rt.factory.output) this.summary['Factory kWh/unit'] = f / rt.factory.output
  }
  solve(p: Project, h: number, input: Input = {}) {
    if (!(h > 0 && isFinite(h))) throw Error('Time step')
    const g = p.grid,
      f = g.finance,
      s = sun(g, this.time),
      r = s.weather,
      off = s.hour < 6 || s.hour >= 22,
      tariff = off ? f.offPeak : f.buy
    const all = p.objects.filter((o) => o.power),
      obstacles = p.objects
        .filter((o) => o.kind === 'Box' || o.power?.role === 'Load')
        .map((o) =>
          new Box3().setFromCenterAndSize(
            new Vector3(...o.position),
            new Vector3(...((o.power ? [5, 8, 5] : o.scale) as [number, number, number])),
          ),
        )
    this.values.clear()
    this.warnings.clear()
    this.inputs = input
    this.supply = {}
    const seen = new Set<string>(),
      groups = new Map<string, Item[]>(),
      warn = (x: string) => this.warnings.add(x)
    const buses = new Set(all.filter((x) => x.power?.enabled && x.power.role === 'Bus').map((x) => x.id))
    const { root, lines } = topology(buses, all, warn)
    for (const o of all) {
      const u = o.power!
      if (u.role === 'Tie' || u.role === 'Bus' || u.role === 'Concept') continue
      if (!u.enabled && u.role !== 'Load') continue
      if (u.role === 'Load' && u.source !== 'Profile') {
        if (seen.has(u.source)) {
          warn('Duplicate meter · ' + u.source)
          continue
        }
        seen.add(u.source)
        this.supply[u.source] = 0
        if (input[u.source] === undefined) warn('Missing live source · ' + u.source)
      }
      const linked = buses.has(u.bus) && u.enabled,
        key = linked ? root.get(u.bus)! : o.id
      if (!linked) warn('Disconnected · ' + o.name)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(o)
    }
    let solar = 0,
      wind = 0,
      hydro = 0,
      thermal = 0,
      load = 0,
      served = 0,
      loss = 0,
      storageLoss = 0,
      charge = 0,
      discharge = 0,
      imp = 0,
      exp = 0,
      dump = 0,
      local = 0,
      green = 0,
      short = 0,
      reduced = 0,
      cap = 0
    const activeStores = new Set<string>()
    for (const [key, list] of groups) {
      let source = 0,
        renew = 0,
        need = 0,
        utility = false
      const cells: Item[] = [],
        demands: { o: Item; kw: number; bus: number }[] = []
      for (const o of list) {
        const u = o.power!,
          v: Row = {}
        this.values.set(o.id, v)
        if (u.role === 'Utility') {
          utility = buses.has(key) && g.policy !== 'Islanded'
          continue
        }
        if (['Pump', 'Hydrogen', 'Battery'].includes(u.role)) {
          cells.push(o)
          continue
        }
        if (u.role === 'Load') {
          const live = u.source !== 'Profile',
            base =
              u.source === 'Profile'
                ? Math.min(u.peakKW, u.baseKW * r.demand * (off ? 0.7 : 1))
                : (input[u.source] ?? 0)
          const reduction = !live && !off && priority.indexOf(u.priority) >= 2 ? base * g.response : 0
          const kw = Math.max(0, base - reduction)
          reduced += reduction
          load += kw
          let bus = Math.min(kw, u.lineKW)
          for (let j = 0; j < 6; j++) bus = Math.min(u.lineKW, kw + branch(u, bus).loss)
          if (branch(u, bus).output + 1e-6 < kw) warn('Branch limit · ' + o.name)
          demands.push({ o, kw, bus })
          need += bus
          v['Requested kW'] = kw
          continue
        }
        let kw = 0
        if (u.role === 'PV') {
          const shadow = g.mode === 'Engineering' ? shade(o, s, obstacles) : 0,
            a = pv(u, s, shadow)
          kw = a.net
          solar += kw
          cap += a.rated
          Object.assign(v, {
            'DC kW': a.dc,
            'AC kW': a.ac,
            'Clipping kW': a.clip,
            'Conversion kW': a.dc * (1 - u.eff),
            'Cell °C': a.cell,
            'POA W/m²': a.poa,
            'Shade %': 100 * shadow,
            tilt: a.tilt,
            az: a.az,
          })
        } else if (u.role === 'Wind') {
          if (u.cutIn >= u.ratedMS || u.ratedMS >= u.cutOut) warn('Invalid wind curve')
          kw = turbine(u, g.density, r.windMS)
          wind += kw
          cap += u.ratedKW
        } else if (u.role === 'Hydro') {
          const available = (this.water.get(o.id) ?? u.volumeM3) + u.inflow * h * 3600,
            flow = Math.min(
              r.flow * u.flowM3s,
              available / (3600 * h),
              u.ratedKW / hydroKW(1, u.headM, u.eff),
            )
          kw = hydroKW(flow, u.headM, u.eff)
          hydro += kw
          cap += u.ratedKW
          v['Reservoir m³'] = clamp(available - flow * h * 3600, 0, u.volumeM3)
          this.water.set(o.id, v['Reservoir m³'])
        } else if (u.role === 'Thermal') {
          kw = Math.min(u.ratedKW, u.heatKW * u.eff)
          thermal += kw
          cap += u.ratedKW
          this.direct += u.heatKW * u.fuelKgKWh * h
          v['Heat recovery kW'] = (u.heatKW - kw) * u.recovery
        }
        const sent = Math.min(kw, u.lineKW),
          line = branch(u, sent)
        if (sent < kw) warn('Branch limit · ' + o.name)
        dump += kw - sent
        loss += line.loss
        source += line.output
        if (u.role !== 'Thermal') renew += line.output
        Object.assign(v, { 'Generation kW': kw, 'Bus kW': line.output, ...line })
      }
      let net = source - need,
        clean = 0,
        storedLocal = 0
      for (const o of cells) {
        const u = o.power!,
          b = this.stores.get(o.id) ?? storage(u)
        activeStores.add(o.id)
        this.stores.set(o.id, b)
        const buy = utility ? Math.max(0, g.importKW - imp) : 0
        let request = net
        if (utility && net < 0) {
          if (g.policy === 'Backup' || g.policy === 'Grid connected') request = Math.min(0, net + buy)
          if (g.policy === 'Peak shaving') request = Math.min(0, net + Math.min(g.peakKW, buy))
        }
        if (utility && off && g.policy === 'Cost') request = net + buy
        const surplus = Math.max(0, net),
          result = dispatch(u, b, request, h)
        const fromSite = Math.min(surplus, result.charge),
          frac = source ? renew / source : 0
        // Attribute only the portion of this interval's charge supplied by on-site generation.
        const added =
          fromSite *
          h *
          (u.role === 'Hydrogen'
            ? Math.min(1, (u.basis === 'LHV' ? 33.33 : 39.4) / u.kWhKg)
            : u.chargeEff) *
          u.pcsIn
        b.local = Math.min(b.energy, b.local + added)
        b.green = Math.min(b.energy, b.green + added * frac)
        charge += result.charge
        discharge += result.discharge
        clean += result.renew
        storedLocal += result.local
        storageLoss += result.loss
        net += result.discharge - result.charge
        Object.assign(this.values.get(o.id)!, result, {
          'Stored kWh': b.energy,
          'SOC %': (100 * b.energy) / (b.health * b.cap),
          'SOH %': 100 * b.health,
          Cycles: b.cycles,
          'Throughput kWh': b.throughput,
          'Bus kW': result.discharge - result.charge,
        })
      }
      const purchase = utility ? Math.min(Math.max(0, -net), Math.max(0, g.importKW - imp)) : 0,
        sale = utility ? Math.min(Math.max(0, net), Math.max(0, g.exportKW - exp)) : 0
      imp += purchase
      exp += sale
      dump += Math.max(0, net - sale)
      let remaining = clamp(need + net + purchase, 0, need),
        actual = 0
      for (const { o, kw, bus } of demands.sort(
        (a, b) => priority.indexOf(a.o.power!.priority) - priority.indexOf(b.o.power!.priority),
      )) {
        const u = o.power!,
          draw = Math.min(remaining, bus),
          line = branch(u, draw),
          supply = Math.min(kw, line.output)
        remaining -= draw
        served += supply
        actual += supply
        loss += draw - supply
        short += kw - supply
        if (u.source !== 'Profile') this.supply[u.source] = supply
        Object.assign(this.values.get(o.id)!, line, {
          'Bus kW': -draw,
          'Served kW': supply,
          'Missing kW': kw - supply,
        })
      }
      local += Math.min(actual, source + storedLocal)
      green += Math.min(actual, Math.min(source, need) * (source ? renew / source : 0) + clean)
      for (const o of list.filter((x) => x.power!.role === 'Utility')) {
        this.values.get(o.id)!['Bus kW'] = purchase - sale
        break
      }
      const ties = lines.filter((o) => root.get(o.power!.bus) === key)
      if (ties.length) {
        const injections = new Map<string, number>(),
          curtailed = Math.max(0, net - sale)
        for (const o of list) {
          const bus = o.power!.bus,
            v = this.values.get(o.id)!,
            amount = v['Bus kW'] ?? 0
          const flow = v['Generation kW'] && source ? amount * (1 - curtailed / source) : amount
          injections.set(bus, (injections.get(bus) ?? 0) + flow)
        }
        dcFlow(ties, injections, this.values, warn)
      }
    }
    const generation = solar + wind + hydro + thermal,
      renewable = solar + wind + hydro,
      residual = generation + imp + discharge - served - charge - exp - dump - loss
    if (Math.abs(residual) > 1e-6 * Math.max(1, generation + imp + discharge)) warn('Balance failure')
    if (short > 1e-6) warn('Unserved demand')
    this.generation += generation * h
    this.renewable += renewable * h
    this.consumed += load * h
    this.bought += imp * h
    this.sold += exp * h
    this.lost += (loss + storageLoss) * h
    this.unmet += short * h
    this.dumped += dump * h
    this.green += green * h
    this.local += local * h
    this.purchase += imp * h * tariff
    this.avoided += (served - imp) * h * tariff
    this.revenue += exp * h * price(f)
    this.peak = Math.max(load, this.peak)
    this.peakBuy = Math.max(imp, this.peakBuy)
    this.daily[s.day] += generation * h
    this.months[[31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365].findIndex((x) => s.day < x)] +=
      generation * h
    const forecast = (j: number) =>
        this.history.reduce((n, x) => n + x[j], 0) / (this.history.length || 1),
      pred = forecast(0),
      gen = forecast(1)
    this.history.push([load, generation])
    if (this.history.length > 12) this.history.shift()
    this.time += h
    this.summary = {
      'Energy h': this.time,
      'Solar kW': solar,
      'Wind kW': wind,
      'Hydro kW': hydro,
      'Thermal kW': thermal,
      'Generation kW': generation,
      'Demand kW': load,
      'Served kW': served,
      'Reduced kW': reduced,
      'Charge kW': charge,
      'Discharge kW': discharge,
      'Import kW': imp,
      'Export kW': exp,
      'Line loss kW': loss,
      'Storage loss kW': storageLoss,
      'Curtail kW': dump,
      'Unserved kW': short,
      'Residual kW': residual,
      'Generated kWh': this.generation,
      'Used demand kWh': this.consumed,
      'Unserved kWh': this.unmet,
      'Stored total kWh': [...activeStores].reduce((n, id) => n + this.stores.get(id)!.energy, 0),
      'Import kWh': this.bought,
      'Export kWh': this.sold,
      'Loss kWh': this.lost,
      'Curtail kWh': this.dumped,
      'Peak demand kW': this.peak,
      'Capacity factor %': cap ? (100 * this.generation) / (cap * this.time) : 0,
      'Self-supply %': this.consumed ? (100 * this.local) / this.consumed : 0,
      'Self-use %': this.renewable ? (100 * this.green) / this.renewable : 0,
      'Purchase KRW': this.purchase,
      'Sales KRW': this.revenue,
      'Indirect kg': this.bought * g.gridKgKWh,
      'Direct kg': this.direct,
      'Avoided kg ≈': (this.consumed - this.unmet - this.bought) * g.gridKgKWh - this.direct,
      'Forecast demand kW': pred,
      'Forecast error kW': load - pred,
      'Forecast gen kW': gen,
      'Sun altitude °': (s.alt * 180) / Math.PI,
      'Sun azimuth °': (s.az * 180) / Math.PI,
      'Horizontal W/m²': s.dni * Math.max(0, Math.sin(s.alt)),
      'EV kW': input.EV ?? 0,
      'UAM kW': input.Aviation ?? 0,
      'Facility draw kW': input.Building ?? 0,
      'Production kW': input.Factory ?? 0,
    }
  }
  finance(g: Project['grid']) {
    const k = this.time ? 8760 / this.time : 0
    return financial(
      g.finance,
      this.generation * k,
      this.revenue * k,
      this.avoided * k - this.peakBuy * g.finance.demandCharge * 12,
      this.purchase * k,
    )
  }
  sample(id: string) {
    return { ...this.summary, ...this.values.get(id) }
  }
  render(p: Project, nodes: Map<string, Object3D>) {
    for (const o of p.objects)
      if (o.power) animate(o, nodes.get(o.id), this.values.get(o.id), this.time, p.grid.direction)
  }
}
export function batch(p: Project, input: Input = {}, hours = p.grid.hours) {
  const e = new EnergyEngine(),
    dt = Number(p.grid.interval) / 60,
    rows: Row[] = [],
    issues = new Set<string>()
  for (let i = 0; i < Math.ceil(hours / dt); i++) {
    e.solve(p, Math.min(dt, hours - i * dt), input)
    for (const issue of e.warnings) issues.add(issue)
    if (i % Math.max(1, Math.ceil(hours / dt / 1000)) === 0) rows.push(e.summary)
  }
  return {
    summary: e.summary,
    months: e.months,
    daily: e.daily,
    rows,
    finance: e.finance(p.grid),
    warnings: [...issues],
  }
}
