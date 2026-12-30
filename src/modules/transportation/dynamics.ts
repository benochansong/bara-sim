import type { Car, Mobility } from './catalog'
import { kWh } from '../electrical/calculations'
import { omega } from '../mechanical/Motion'
export const rad = Math.PI / 180,
  clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const mps = (kmh: number) => kmh / 3.6,
  kinetic = (mass: number, v: number) => (mass * v * v) / 2,
  force = (m: number, a: number) => m * a
export function stopping(v: number, decel: number, reaction: number) {
  if (decel <= 0) throw Error('Deceleration')
  const brake = (v * v) / (2 * decel),
    delay = Math.abs(v) * reaction
  return { brake, delay, total: brake + delay }
}
export const range = (kwh: number, wh: number) => (wh > 0 ? (1000 * kwh) / wh : undefined)
export const minutes = (kwh: number, kw: number) => (kw > 0 ? (60 * kwh) / kw : undefined)
export function angles(c: Car, angle: number) {
  const a = clamp(angle, -c.limit, c.limit) * rad,
    f = c.steering === 'Rear' ? 0 : a,
    r = c.steering === 'Front' ? 0 : -a,
    k = (Math.tan(f) - Math.tan(r)) / c.base
  return {
    f,
    r,
    k,
    radius: k ? Math.abs(1 / k) : undefined,
    wheel: (front: boolean, side: number) =>
      Math.atan(Math.tan(front ? f : r) / Math.max(0.05, 1 - (side * k * c.track) / 2)),
  }
}
export function loads(c: Car, v: number, m: number, slope: number, wind: number, g = 9.81) {
  const drag = 0.5 * 1.225 * c.cd * c.area * (v + wind) * Math.abs(v + wind),
    roll = c.rolling * m * g * Math.cos(slope),
    grade = m * g * Math.sin(slope)
  return { drag, roll, grade }
}
export function initial(c: Car) {
  return {
    v: mps(c.initial),
    angle: 0,
    spin: 0,
    energy: (c.capacity * c.health * c.soc) / 100,
    used: 0,
    recovered: 0,
    temp: c.temperature,
    travel: 0,
    lift: 0,
    vz: 0,
    wheelZ: 0,
    wheelV: 0,
    braking: 0,
    metrics: {} as Record<string, number>,
  }
}
export type Dynamics = ReturnType<typeof initial>
export function charge(c: Car, d: Dynamics, input: number, eff: number, dt: number) {
  const gain = Math.max(
    0,
    Math.min(
      (c.capacity * c.health * c.goal) / 100 - d.energy,
      (Math.min(input * eff, c.charge) * c.chargeEff * dt) / 3600,
    ),
  )
  d.energy += gain
  return gain / (eff * c.chargeEff)
}
export function friction(m: Mobility, c: Car, road = 1) {
  return m.friction * road * c.grip * { Clear: 1, Rain: 0.65, Snow: 0.4, Fog: 1, Icy: 0.15 }[m.weather]
}
export function dynamics(
  c: Car,
  d: Dynamics,
  env: Mobility,
  dt: number,
  input: {
    throttle: number
    brake: number
    steer: number
    reverse: boolean
    slope: number
    mu: number
    load: number
    gravity: number
  },
) {
  const mass = c.mass + c.load + input.load,
    g = input.gravity,
    angle = input.slope,
    v = d.v,
    sign = input.reverse ? -1 : 1
  const { drag, roll, grade } = loads(c, v, mass, angle, env.wind, g),
    traction = input.mu * g * mass * Math.cos(angle)
  const powerLimit = c.ev
    ? Math.max(0, Math.min(c.discharge, (d.energy * 3600) / dt) - c.aux - c.ac) * 1000 * c.eff
    : Infinity
  const demand = clamp(input.throttle, 0, 1) * c.force
  const drive = sign * Math.min(c.maxAcc * mass, traction, demand, powerLimit / Math.max(1, Math.abs(v)))
  const brake = Math.min(traction, c.brakeForce * clamp(input.brake, 0, 1))
  const free = v + ((drive - grade - drag) * dt) / mass
  const next = Math.sign(free) * Math.max(0, Math.abs(free) - ((roll + brake) * dt) / mass)
  d.v = clamp(next, -Math.min(12, mps(c.maxSpeed)), mps(c.maxSpeed))
  const mid = (d.v + v) / 2,
    dist = mid * dt,
    a = (d.v - v) / dt
  d.travel += Math.abs(dist)
  d.spin += dist / c.radius
  if (input.brake > 0) d.braking += Math.abs(dist)
  else if (Math.abs(v) > 0.01) d.braking = 0
  d.angle += clamp(clamp(input.steer, -c.limit, c.limit) - d.angle, -c.response * dt, c.response * dt)
  const steering = angles(c, d.angle)
  const rpm = ((d.v / c.radius) * c.ratio * 30) / Math.PI,
    torque = (drive * c.radius) / c.ratio,
    power = torque * omega(rpm)
  const consumed = c.ev
    ? Math.min(d.energy, kWh(Math.max(0, drive * mid) / c.eff + (c.aux + c.ac) * 1000, dt))
    : kWh(Math.max(0, drive * mid), dt)
  const recovery = c.ev
    ? Math.max(
        0,
        Math.min(
          c.capacity * c.health - d.energy,
          kWh(
            (Math.min(brake * Math.abs(mid), Math.max(0, kinetic(mass, v) - kinetic(mass, d.v)) / dt) *
              c.regen) /
              100,
            dt,
          ),
          (c.charge * dt) / 3600,
        ),
      )
    : 0
  d.energy = clamp(d.energy - consumed + recovery, 0, c.capacity * c.health)
  d.used += consumed
  d.recovered += recovery
  d.temp += dt * ((env.ambient - d.temp) / 1800 + Math.abs(power) * 0.00000025)
  // Sprung and unsprung masses, semi-implicit integration.
  const road = env.bump * Math.max(0, Math.sin(d.travel * 1.2)),
    steps = Math.ceil(dt / 0.001),
    h = dt / steps
  for (let i = 0; i < steps; i++) {
    const f = c.spring * (d.wheelZ - d.lift) + c.damper * (d.wheelV - d.vz)
    d.vz += (h * 4 * f) / mass
    d.lift += d.vz * h
    d.wheelV += (h * (180000 * (road - d.wheelZ) - f)) / 40
    d.wheelZ += d.wheelV * h
  }
  if (!Number.isFinite(d.lift) || Math.abs(d.lift) > 10) throw Error('Suspension')
  const netKWh = d.used - d.recovered,
    wh = d.travel > 0.5 ? (netKWh * 1e6) / d.travel : 0
  d.metrics = {
    'Speed km/h': d.v * 3.6,
    'Speed m/s': d.v,
    'Acceleration m/s²': a,
    'Steer °': d.angle,
    'Net force N': force(mass, a),
    'Drive N': drive,
    'Brake N': brake,
    'Front brake N': (brake * c.bias) / 100,
    'Rear brake N': brake * (1 - c.bias / 100),
    'Brake m': d.braking,
    'ABS concept': +(input.brake * c.brakeForce > traction),
    'Drag N': drag,
    'Roll N': roll,
    'Grade N': grade,
    'Kinetic J': kinetic(mass, d.v),
    'Motor kW': power / 1000,
    'Torque Nm': torque,
    RPM: rpm,
    'Wheel rad/s': d.v / c.radius,
    'Body mm': d.lift * 1000,
    'Wheel mm': d.wheelZ * 1000,
    'Vertical m/s': d.vz,
    'Yaw rad/s': d.v * steering.k,
    'Distance m': d.travel,
    ...(steering.radius ? { 'Radius m': steering.radius } : {}),
    ...(c.ev
      ? {
          'Battery kWh': d.energy,
          'Recovered kWh': d.recovered,
          'Used kWh': d.used,
          'Net kWh': netKWh,
          'Battery °C ≈': d.temp,
          'Current A ≈': ((consumed - recovery) * 3600000) / dt / c.voltage,
          ...(wh > 0
            ? {
                'Wh/km': wh,
                'kWh/100km': wh / 10,
                'km/kWh': 1000 / wh,
                'Range km ≈': range(d.energy, wh)!,
              }
            : {}),
        }
      : { 'Shaft kWh': d.used }),
  }
  return {
    dist,
    turn: dist * steering.k,
    slip: Math.atan((Math.tan(steering.f) + Math.tan(steering.r)) / 2),
  }
}
export function business(b: Mobility['business'], factor = 1) {
  const trips = Math.floor(b.trips * b.vehicles * factor),
    fare = b.base + b.km * b.perKm,
    revenue = trips * fare,
    km = (trips * b.km) / (1 - b.empty / 100),
    variable = km * ((b.wh * b.price) / 1000 + b.maintenance),
    fixed = b.vehicles * (b.insurance + b.software + b.monitor + b.other),
    cost = fixed + variable,
    profit = revenue - cost,
    capital = b.purchase * b.vehicles + b.infrastructure,
    margin = fare - (b.km / (1 - b.empty / 100)) * ((b.wh * b.price) / 1000 + b.maintenance)
  return {
    Trips: trips,
    'Revenue / day': revenue,
    'Revenue / 30d': revenue * 30,
    'Revenue / 365d': revenue * 365,
    'Revenue / vehicle': revenue / b.vehicles,
    'Total km': km,
    'Energy cost': (km * b.wh * b.price) / 1000,
    Maintenance: km * b.maintenance,
    'Cost / day': cost,
    'Profit / day': profit,
    Capital: capital,
    'Service demand %': (100 * trips * b.minutes) / (60 * b.hours * b.vehicles),
    ...(km ? { 'Cost / km': cost / km } : {}),
    ...(margin > 0 ? { 'Break-even trips': Math.ceil(fixed / margin) } : {}),
    ...(profit > 0 ? { 'Payback days': capital / profit } : {}),
  }
}
