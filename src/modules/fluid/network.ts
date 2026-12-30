import { type Fluid, has, valves } from './catalog'
import { type Part, isCylinder, isPipe, isTank, geometryError, route, length, tankArea } from './design'
import {
  hydro,
  pipeFlow,
  pumpRise,
  powered,
  gasDensity,
  effective,
  opening,
  resistance,
  area,
} from './calculations'
export type Edge = { a: Part; b: Part; o: Part; L: number }
export type Conditions = {
  volume: Map<string, number>
  rpm: Map<string, number>
  stroke: Map<string, number>
  receiver: Map<string, number>
}
export const conditions = (): Conditions => ({
  volume: new Map(),
  rpm: new Map(),
  stroke: new Map(),
  receiver: new Map(),
})
export function network(parts: Part[]) {
  if (parts.length > 128) throw Error('Limit')
  const index = new Map(parts.map((o) => [o.id, o])),
    nodes = parts.filter((x) => !isPipe(x)),
    edges: Edge[] = [],
    incoming = new Map<string, Edge[]>(),
    outgoing = new Map<string, Edge[]>()
  for (const o of parts.filter(isPipe)) {
    const err = geometryError(o, index)
    if (err) throw Error(err + '|' + o.name)
    const a = index.get(o.line.from)!,
      b = index.get(o.line.to)!,
      edge = { o, a, b, L: length(route(o, index)) }
    edges.push(edge)
    incoming.set(b.id, [...(incoming.get(b.id) ?? []), edge])
    outgoing.set(a.id, [...(outgoing.get(a.id) ?? []), edge])
  }
  for (const n of nodes) {
    const i = incoming.get(n.id)?.length ?? 0,
      j = outgoing.get(n.id)?.length ?? 0
    if (!i && !j && !isTank(n)) throw Error('Disconnected|' + n.name)
    if ((powered(n) || has(valves, n.kind) || isCylinder(n)) && (i !== 1 || j !== 1))
      throw Error('Ports|' + n.name)
    if ((n.kind === 'Tee Joint' && i + j > 3) || (n.kind === 'Cross Joint' && i + j > 4))
      throw Error('Ports|' + n.name)
  }
  return { index, nodes, edges, incoming, outgoing }
}
export type Graph = ReturnType<typeof network>
// Partial pivoting. Singular systems (including missing pressure references) are rejected.
function linear(m: number[][]) {
  const n = m.length
  for (let i = 0; i < n; i++) {
    let best = i
    for (let j = i + 1; j < n; j++) if (Math.abs(m[j][i]) > Math.abs(m[best][i])) best = j
    if (!(Math.abs(m[best][i]) > 1e-13)) throw Error('Singular')
    ;[m[i], m[best]] = [m[best], m[i]]
    for (let j = i + 1; j < n; j++) {
      const f = m[j][i] / m[i][i]
      if (!f) continue
      for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k]
    }
  }
  const x = Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let b = m[i][n]
    for (let j = i + 1; j < n; j++) b -= m[i][j] * x[j]
    x[i] = b / m[i][i]
  }
  return x
}
export function direction(graph: Graph, o: Part) {
  let a = o
  for (let i = 0; i < graph.nodes.length; i++) {
    const e = graph.incoming.get(a.id)?.[0]
    if (!e) break
    a = e.a
    if (a.kind === 'Directional Control Valve') return a.line.direction
  }
  return o.line.direction
}
function boundary(o: Part, f: Fluid, s: Conditions) {
  const p = o.line
  if (o.kind === 'Air Receiver') return s.receiver.get(o.id) ?? p.pressure * 1000
  if (isTank(o))
    return (
      p.pressure * 1000 + hydro(f.rho, (s.volume.get(o.id) ?? o.equipment.initial) / 1000 / tankArea(o))
    )
  if (['Source', 'Outlet', 'Pressure Boundary'].includes(o.kind))
    return (
      p.pressure * 1000 * (p.fault === 'Reverse flow' ? -1 : p.fault === 'Abnormal pressure' ? 3 : 1)
    )
  return undefined
}
export function evaluate(
  e: Edge,
  f: Fluid,
  s: Conditions,
  pin: number,
  pout: number,
  rate: number,
  dir: string,
) {
  const { a, b, o, L } = e,
    p = o.line,
    ap = a.line,
    gas = f.medium === 'Air',
    absIn = pin + f.ambient,
    absOut = pout + f.ambient
  const speed = s.rpm.get(a.id) ?? a.equipment.rpm
  const rise = pumpRise(a, rate / 1000, speed, f)
  const rho = gas ? gasDensity(Math.max(1000, (absIn + rise + absOut) / 2), f.temp) : f.rho
  // Gas unknowns are reference L/s. Density varies with local absolute pressure.
  const mass = (rate / 1000) * (gas ? gasDensity(f.ambient, f.temp) : f.rho),
    q = mass / rho
  const regulating =
    (ap.automatic || a.kind === 'Pressure Regulator' || a.kind === 'Pressure Reducing Valve') &&
    has(valves, a.kind)
  const u =
      has(valves, a.kind) && !a.equipment.enabled
        ? 0
        : regulating && ap.fault !== 'Valve failure'
          ? 1
          : opening(a, pin, pout),
    cylinder = isCylinder(a),
    retract = dir === 'Retract',
    A = cylinder ? effective(ap, retract) : 0
  const pos = s.stroke.get(a.id) ?? 0
  const blocked = cylinder && dir !== 'Hold' && (retract ? pos <= 0 : pos >= ap.stroke)
  const actuator = cylinder ? ap.load / A : 0
  const valveK = resistance(a, u),
    extra = cylinder ? 20 : 0
  const flow = pipeFlow(q, p.diameter, L, p.roughness, p.k + valveK + extra, rho, f.mu)
  const elevation = hydro(rho, b.position[1] - a.position[1])
  const reduction = regulating ? Math.max(0, pin - ap.setpoint * 1000) : 0
  const available = pin - pout + rise - elevation - actuator - reduction
  const closed =
    p.fault === 'Blockage' ||
    a.kind === 'Pipe Cap' ||
    blocked ||
    !u ||
    (powered(a) && (!speed || !a.equipment.enabled || ap.fault === 'Pump failure')) ||
    ((a.kind === 'Check Valve' || powered(a) || cylinder || a.kind.includes('Relief')) &&
      available <= 0 &&
      rate <= 0) ||
    (isTank(a) &&
      a.kind !== 'Air Receiver' &&
      (s.volume.get(a.id) ?? a.equipment.initial) <= 0 &&
      available > 0) ||
    (isTank(b) &&
      b.kind !== 'Air Receiver' &&
      (s.volume.get(b.id) ?? b.equipment.initial) <= 0 &&
      available < 0)
  const loss = flow.major + flow.minor
  const drop = available - Math.sign(q) * loss
  // Isothermal pressure-squared line model with an ideal-gas sonic upper bound.
  const maxMass = gas
    ? area(p.diameter) *
      Math.max(absIn + rise, absOut, 1) *
      Math.sqrt(1.4 / (287.05 * (f.temp + 273.15))) *
      (2 / 2.4) ** 3
    : Infinity
  const cap = gas ? (maxMass * 1000) / gasDensity(f.ambient, f.temp) : Infinity
  const residual = closed ? rate : -drop / 1000
  const local = ((valveK + extra) * rho * flow.v ** 2) / 2
  const deviceDrop = cylinder && closed ? pin - pout : actuator + local * Math.sign(q) + reduction
  return {
    ...flow,
    rate,
    q,
    mass,
    rho,
    pin,
    pout,
    rise,
    loss,
    elevation,
    local,
    u: reduction > 0 ? Math.sqrt(local / (local + reduction)) : u,
    closed,
    residual,
    A,
    deviceDrop,
    dir,
    speed,
    cap,
  }
}
export type Reading = ReturnType<typeof evaluate>
export function solve(
  graph: Graph,
  f: Fluid,
  s: Conditions,
  warm?: number[],
  limit = 55,
  forced?: { id: string; rate: number },
) {
  if (f.medium === 'Steam') throw Error('Steam')
  if (!(f.rho > 0 && f.mu > 0 && f.temp > -273.15 && f.ambient > 0)) throw Error('Input')
  const { nodes, edges } = graph,
    fixed = new Map<string, number>(),
    free = new Map<string, number>()
  for (const o of nodes) {
    const value = boundary(o, f, s)
    if (value !== undefined) fixed.set(o.id, value)
    else free.set(o.id, free.size)
  }
  if (!fixed.size) throw Error('Reference')
  const n = free.size + edges.length,
    dirs = edges.map((e) => (isCylinder(e.a) ? direction(graph, e.a) : 'Extend'))
  const pressure = (x: number[], o: Part) => fixed.get(o.id) ?? x[free.get(o.id)!] * 1000
  // Unknowns in kPa and L/s keep the pressure and mass-balance rows similarly scaled.
  let x =
    warm?.length === n
      ? [...warm]
      : Array.from({ length: n }, (_, i) =>
          i < free.size ? [...fixed.values()].reduce((a, b) => a + b, 0) / fixed.size / 1000 : 0.1,
        )
  function assemble(x: number[], jac: boolean) {
    const r = Array<number>(n).fill(0),
      m = jac ? Array.from({ length: n }, () => Array<number>(n + 1).fill(0)) : []
    for (const o of nodes) {
      const row = free.get(o.id)
      if (row !== undefined && o.kind === 'Flow Source') r[row] = o.line.flow
    }
    for (let k = 0; k < edges.length; k++) {
      const e = edges[k],
        i = free.get(e.a.id),
        j = free.get(e.b.id),
        h = free.size + k,
        pa = pressure(x, e.a),
        pb = pressure(x, e.b),
        q = x[h]
      const R = (a: number, b: number, v: number) =>
        forced?.id === e.a.id ? v - forced.rate : evaluate(e, f, s, a, b, v, dirs[k]).residual
      const leak = e.o.line.fault === 'Leak' ? 0.1 : 0,
        alpha = q >= 0 ? 1 : 1 - leak,
        beta = q >= 0 ? 1 - leak : 1
      if (i !== undefined) r[i] -= q * alpha
      if (j !== undefined) r[j] += q * beta
      r[h] = R(pa, pb, q)
      if (!jac) continue
      if (i !== undefined) {
        m[i][h] = -alpha
        m[h][i] = (R(pa + 0.1, pb, q) - r[h]) * 10000
      }
      if (j !== undefined) {
        m[j][h] = beta
        m[h][j] = (R(pa, pb + 0.1, q) - r[h]) * 10000
      }
      m[h][h] = (R(pa, pb, q + 0.00001) - r[h]) * 1e5
    }
    if (jac) for (let i = 0; i < n; i++) m[i][n] = -r[i]
    return { m, error: Math.max(0, ...r.map(Math.abs)) }
  }
  for (let iteration = 0; iteration < limit; iteration++) {
    const { m, error } = assemble(x, true)
    if (error < 1e-7) {
      if (nodes.some((o) => !Number.isFinite(pressure(x, o)) || pressure(x, o) + f.ambient <= 0))
        throw Error('Absolute')
      if (n) linear(m)
      const readings = new Map<string, Reading>(),
        net = new Map<string, number>()
      edges.forEach((e, i) => {
        const v = evaluate(e, f, s, pressure(x, e.a), pressure(x, e.b), x[i + free.size], dirs[i])
        if (Math.abs(v.rate) > v.cap) throw Error('Sonic|' + e.o.name)
        readings.set(e.o.id, v)
        const leak = e.o.line.fault === 'Leak' ? 0.1 : 0
        net.set(e.a.id, (net.get(e.a.id) ?? 0) - v.rate * (v.rate < 0 ? 1 - leak : 1))
        net.set(e.b.id, (net.get(e.b.id) ?? 0) + v.rate * (v.rate > 0 ? 1 - leak : 1))
      })
      return {
        x,
        iteration,
        error,
        readings,
        net,
        pressure: new Map(nodes.map((o) => [o.id, pressure(x, o)])),
      }
    }
    const step = linear(m)
    let scale = 1
    while (
      scale > 1 / 128 &&
      assemble(
        x.map((v, i) => v + step[i] * scale),
        false,
      ).error >= error
    )
      scale /= 2
    x = x.map((v, i) => v + scale * step[i])
  }
  throw Error('Convergence')
}
export type Solution = ReturnType<typeof solve>
