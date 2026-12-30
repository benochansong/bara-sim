import { Vector3, Ray, Box3 } from 'three'
import type { Item } from '../../core/project/model'
import type { Grid, Unit } from './catalog'
const d = Math.PI / 180
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const watts = (G: number, A: number, eff: number) => G * A * eff,
  windW = (rho: number, A: number, v: number) => 0.5 * rho * A * v ** 3,
  hydroKW = (flow: number, head: number, eff: number) => 9.81 * flow * head * eff,
  lossW = (I: number, R: number, phases = 1) => I * I * R * phases
// NOAA General Solar Position Calculations, 365-day calendar, azimuth clockwise from north.
export function sun(g: Grid, h: number) {
  const { sin, cos, PI, atan2, asin } = Math,
    t = g.hour + h,
    hour = t % 24,
    day = (g.day - 1 + Math.floor(t / 24)) % 365,
    y = ((2 * PI) / 365) * (day + (hour - 12) / 24),
    eq =
      229.18 *
      (0.000075 + 0.001868 * cos(y) - 0.032077 * sin(y) - 0.014615 * cos(2 * y) - 0.040849 * sin(2 * y)),
    dec =
      0.006918 -
      0.399912 * cos(y) +
      0.070257 * sin(y) -
      0.006758 * cos(2 * y) +
      0.000907 * sin(2 * y) -
      0.002697 * cos(3 * y) +
      0.00148 * sin(3 * y),
    a = (hour * 15 + eq / 4 + g.longitude - 15 * g.zone - 180) * d,
    l = g.latitude * d,
    alt = asin(clamp(sin(l) * sin(dec) + cos(l) * cos(dec) * cos(a), -1, 1)),
    az = atan2(sin(a), cos(a) * sin(l) - Math.tan(dec) * cos(l)) + PI
  const weather = g.rows[Math.floor(t) % g.rows.length] ?? g.weather
  return { hour, day, alt, az, weather, dni: alt > 0 ? weather.dni * (1 - weather.cloud) : 0 }
}
export type Sun = ReturnType<typeof sun>
export function shade(o: Item, s: Sun, obstacles: Box3[]) {
  if (!obstacles.length || s.alt <= 0) return 0
  const dir = new Vector3(
      Math.sin(s.az) * Math.cos(s.alt),
      Math.sin(s.alt),
      -Math.cos(s.az) * Math.cos(s.alt),
    ),
    hit = new Vector3()
  let n = 0
  for (let x = -1; x <= 1; x++)
    for (let z = -1; z <= 1; z++) {
      const ray = new Ray(new Vector3(...o.position).add(new Vector3(x * 0.45, 1, z * 0.65)), dir)
      if (obstacles.some((b) => ray.intersectBox(b, hit))) n++
    }
  return n / 9
}
export const fit = (u: Unit) =>
  Math.floor((u.siteM2 * (1 - u.aisles)) / (u.areaM2 + u.spacingM * Math.sqrt(u.areaM2)))
export function pv(u: Unit, s: Sun, shadow = 0) {
  const tilt = u.tracking === 'Dual' ? Math.PI / 2 - s.alt : u.tilt * d,
    az = u.tracking === 'Fixed' ? u.azimuth * d : s.az,
    poa =
      s.dni *
      Math.max(
        0,
        Math.sin(s.alt) * Math.cos(tilt) + Math.cos(s.alt) * Math.sin(tilt) * Math.cos(az - s.az),
      ),
    rated = (watts(1000, u.areaM2, u.pvEff) * u.count) / 1000,
    cell = s.weather.tempC + 0.03 * poa,
    dc = ((rated * poa) / 1000) * Math.max(0, 1 + u.gamma * (cell - 25)) * (1 - u.shade) * (1 - shadow),
    ac = Math.min(u.ratedKW, dc * u.eff)
  return {
    tilt,
    az,
    poa,
    cell,
    rated,
    dc,
    ac,
    clip: Math.max(0, dc * u.eff - ac),
    net: Math.max(0, ac - (u.tracking === 'Fixed' ? 0 : (u.trackW * u.count) / 1000)),
  }
}
export function turbine(u: Unit, rho: number, v: number) {
  if (v < u.cutIn || v >= u.cutOut || u.ratedMS <= u.cutIn || u.ratedMS >= u.cutOut) return 0
  const physical = (windW(rho, Math.PI * (u.diameterM / 2) ** 2, v) * u.cp * u.eff) / 1000
  return Math.min(
    u.ratedKW,
    physical,
    u.curve === 'Physical'
      ? Infinity
      : u.ratedKW * clamp((v ** 3 - u.cutIn ** 3) / (u.ratedMS ** 3 - u.cutIn ** 3)),
  )
}
export function branch(u: Unit, kw: number) {
  const phases = u.branch === 'DC' ? 1 : 3,
    amps = (kw * 1000) / (Math.sqrt(phases) * u.primaryV),
    loss = Math.min(
      kw,
      lossW(amps, u.ohmKm * u.lengthKm, phases) / 1000 +
        (u.branch === 'Transformer' ? kw * (1 - u.transformEff) : 0),
    )
  return {
    amps,
    loss,
    output: kw - loss,
    secondary: u.primaryV / u.turns,
    angle: (kw * 1000 * u.reactance) / u.primaryV ** 2,
  }
}
export function storage(u: Unit) {
  const cap = u.role === 'Pump' ? (u.volumeM3 * 9.81 * u.headM) / 3600 : u.capacityKWh
  return {
    cap,
    health: u.health,
    energy: (cap * u.health * u.soc) / 100,
    green: 0,
    local: 0,
    throughput: 0,
    cycles: 0,
  }
}
export type Store = ReturnType<typeof storage>
export function dispatch(u: Unit, b: Store, net: number, h: number, green = 0, local = 0) {
  const start = b.energy,
    limit = b.cap * b.health,
    hyd = u.role === 'Hydrogen',
    specific = u.basis === 'LHV' ? 33.33 : 39.4,
    ein = (hyd ? Math.min(1, specific / u.kWhKg) : u.chargeEff) * u.pcsIn,
    eout = u.dischargeEff * u.pcsOut,
    idle = Math.min(start, u.standbyKW * h),
    ready = start - idle,
    charge = Math.max(0, Math.min(net, u.chargeKW, u.ratedKW, (limit - ready) / h / ein)),
    discharge = Math.max(
      0,
      Math.min(-net, u.dischargeKW, u.ratedKW, ((ready - (limit * u.reserve) / 100) * eout) / h),
    ),
    ratio = start ? b.green / start : 0,
    share = start ? b.local / start : 0,
    delta = charge * h * ein,
    draw = (discharge * h) / eout
  b.throughput += delta + draw
  b.cycles = b.throughput / (2 * b.cap)
  if (u.role === 'Battery')
    b.health = clamp(
      b.health - (u.fadeCycle * (delta + draw)) / (2 * b.cap) - (u.fadeYear * h) / 8760,
      0.001,
      1,
    )
  b.energy = clamp(ready + delta - draw, 0, b.cap * b.health)
  b.green = clamp((ready - draw) * ratio + delta * green, 0, b.energy)
  b.local = clamp((ready - draw) * share + delta * local, 0, b.energy)
  return {
    charge,
    discharge,
    renew: discharge * ratio,
    local: discharge * share,
    loss: (start - b.energy) / h + charge - discharge,
    kg: hyd ? b.energy / specific : 0,
    water: u.role === 'Pump' ? (b.energy * 3600) / (9.81 * u.headM) : 0,
    heat: hyd ? ((draw * (1 - eout)) / h) * u.recovery : 0,
  }
}
