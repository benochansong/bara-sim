import type { Plane, Sky } from './catalog'
export const rad = Math.PI / 180,
  clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export const weight = (kg: number, g = 9.81) => kg * g,
  twr = (t: number, w: number) => t / w,
  pack = (kWh: number, whkg: number) => (1000 * kWh) / whkg,
  minutes = (kwh: number, kw: number) => (60 * kwh) / kw,
  km = (kmh: number, min: number) => (kmh * min) / 60
export const induced = (T: number, rho: number, A: number) => T ** 1.5 / Math.sqrt(2 * rho * A)
export function aero(rho: number, v: number, area: number, cl: number, cd: number) {
  const q = 0.5 * rho * v * v
  return { q, lift: q * area * cl, drag: q * area * cd, ratio: cl / cd }
}
export function polar(c: Plane, a = c.alpha) {
  const angle = a + 2 + c.camber * 70 + c.flap * 0.25
  const cl =
    0.09 *
    clamp(angle, -16, 16) *
    Math.exp(-Math.max(0, Math.abs(angle) - 16) / 12) *
    (1 - c.spoiler / 90)
  return {
    cl,
    cd: c.cd + 0.048 * cl * cl + 0.001 * c.flap + 0.003 * c.spoiler + 0.9 * Math.sin(a * rad) ** 2,
  }
}
export function estimate(c: Plane, w: Sky, extra = 0, g = 9.81, distance = 0, heading = 0) {
  const battery = pack(c.packKWh, c.packWhKg),
    payload = c.people * c.personKg + c.cargoKg,
    mass = c.emptyKg + battery + payload + extra,
    W = weight(mass, g),
    disk = Math.PI * (c.diameterM / 2) ** 2 * c.rotors,
    shaft = Math.min(c.motorKW, Math.max(0, c.dischargeKW - c.auxKW)) * 1000 * c.efficiency,
    maxT = c.rpm ? Math.pow(shaft * Math.sqrt(2 * w.density * disk), 2 / 3) : 0,
    hover = induced(W, w.density, disk) / 1000 / c.efficiency + c.auxKW,
    { cl, cd } = polar(c),
    a = aero(w.density, c.cruiseMS, c.areaM2, c.architecture === 'Multi' ? 0 : cl, cd),
    cruise =
      c.auxKW +
      (a.drag * c.cruiseMS + induced(Math.max(0, W - a.lift), w.density, disk)) / 1000 / c.efficiency,
    usable = c.packKWh * c.health,
    available = (usable * Math.max(0, c.soc - c.reserve)) / 100,
    ground = c.cruiseMS + w.windMS * Math.cos(w.windDeg * rad - heading),
    vertical = c.architecture === 'Wing' ? 0 : (2 * c.heightM) / 3 + 10,
    overhead = (hover * vertical) / 3600 + (W * c.heightM) / 3600000 / c.efficiency,
    time = minutes(Math.max(0, available - overhead), Math.max(0.001, cruise)),
    range = km(Math.max(0, ground) * 3.6, time),
    seconds = distance / Math.max(0.01, ground) + vertical,
    need = overhead + (cruise * distance) / Math.max(0.01, ground) / 3600
  return {
    battery,
    payload,
    mass,
    W,
    disk,
    maxT,
    hover,
    cruise,
    usable,
    available,
    time,
    range,
    seconds,
    need,
    ground,
    cl,
    cd,
    ...a,
    TWR: twr(maxT, W),
    'Wing N/m²': W / c.areaM2,
    'Disk N/m²': W / disk,
    'Potential J': W * c.heightM,
  }
}
export function business(b: Sky['market'], c: Plane, fleet = b.fleet, factor = 1) {
  const cycle = b.flightMin + b.turnMin + b.chargeMin,
    flights =
      Math.min(b.flights, Math.floor(Math.max(0, b.availableH * 60 - b.maintenanceMin) / cycle)) * fleet,
    passengers = Math.min(b.demand, flights * c.seats * Math.min(1, b.occupancy * factor)),
    revenue = passengers * c.fare + b.otherRevenueDay,
    cost =
      (b.leaseDay + b.insuranceDay + b.operatorDay) * fleet +
      b.staffDay +
      b.facilityDay +
      b.subscriptionDay +
      b.financeDay +
      b.otherDay +
      flights * (b.rate * b.tripKWh + b.maintenanceTrip + b.packTrip + b.trafficTrip),
    investment =
      b.price * fleet + b.construction + b.land + b.terminal + b.chargers + b.hangar + b.software,
    profit = (revenue - cost) * b.days
  return {
    fleet,
    flights,
    passengers,
    revenue,
    cost,
    investment,
    'Annual trips': passengers * b.days,
    'Monthly trips': (passengers * b.days) / 12,
    'Monthly revenue': (revenue * b.days) / 12,
    'Annual revenue': revenue * b.days,
    'Annual net': profit,
    '5y cash': profit * 5 - investment,
    'Cost / trip': flights ? cost / flights : undefined,
    'Revenue / trip': flights ? revenue / flights : undefined,
    'Cost / pax': passengers ? cost / passengers : undefined,
    'Break even %':
      flights * c.seats * c.fare
        ? (100 * Math.max(0, cost - b.otherRevenueDay)) / (flights * c.seats * c.fare)
        : undefined,
    'Payback y': profit > 0 ? investment / profit : undefined,
  }
}
