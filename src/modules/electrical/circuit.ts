import {
  has,
  meters,
  pending,
  protection,
  relays,
  sources,
  switches,
  panels,
  type Control,
  type Terminal,
} from './catalog'
import type { Item } from '../../core/project/model'
export type Component = Item & { electric: Terminal }
export const component = (x: Item): x is Component => !!x.electric
export const standAlone = (o: Component) => has(panels, o.kind) || ['PLC', 'Counter'].includes(o.kind)
export const pin = (o: Item, i: number) => o.id + ':' + i
export const pins = (o: Component) =>
  standAlone(o) ? [] : o.kind === 'Ground Terminal' ? [pin(o, 0)] : [pin(o, 0), pin(o, 1)]
export const contact = (nc: boolean, input: boolean) => (nc ? !input : input)
export function conducting(o: Component, coils: Set<string>, trips: Set<string>) {
  const k = o.kind,
    p = o.electric
  if (has(protection, k)) return !trips.has(o.id)
  if (k === 'Normally Open Contact' || k === 'Normally Closed Contact')
    return contact(k === 'Normally Closed Contact', p.coil ? coils.has(p.coil) : p.switch)
  return k === 'Emergency Stop Switch' ? !p.switch : p.switch
}
function solveMatrix(a: number[][]) {
  const n = a.length
  for (let i = 0; i < n; i++) {
    let b = i
    for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[b][i])) b = j
    if (Math.abs(a[b][i]) < 1e-15) throw Error('Floating node or conflicting sources')
    ;[a[i], a[b]] = [a[b], a[i]]
    for (let j = i + 1; j < n; j++) {
      if (!a[j][i]) continue
      const f = a[j][i] / a[i][i]
      for (let k = i; k <= n; k++) a[j][k] -= f * a[i][k]
    }
  }
  const result = Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let b = a[i][n]
    for (let j = i + 1; j < n; j++) b -= a[i][j] * result[j]
    result[i] = b / a[i][i]
    if (!isFinite(result[i])) throw Error('Solver failure')
  }
  return result
}
export type Reading = { v: number; i: number; w: number; r: number; active: boolean }
export function circuit(
  parts: Component[],
  c: Control,
  coils = new Set<string>(),
  trips = new Set<string>(),
) {
  const nodes = new Map<string, string>(),
    wired = new Set<string>()
  const find = (k: string): string => {
    const p = nodes.get(k)
    if (!p) throw Error('Invalid connection')
    if (p === k) return k
    const r = find(p)
    nodes.set(k, r)
    return r
  }
  const join = (a: string, b: string) => nodes.set(find(a), find(b))
  for (const o of parts) for (const t of pins(o)) nodes.set(t, t)
  if (nodes.size > 256) throw Error('Circuit limit')
  for (const w of c.wires) {
    if (w.a === w.b) throw Error('Invalid connection')
    join(w.a, w.b)
    wired.add(w.a)
    wired.add(w.b)
  }
  const used = parts.filter((o) => pins(o).some((t) => wired.has(t)))
  const readings = new Map<string, Reading>(),
    voltages = new Map<string, number>()
  const empty = { readings, voltages, total: 0, equivalent: 0, open: true, voltage: 0, current: 0 }
  if (!used.length) return empty
  const grounds = used.filter((o) => o.kind === 'Ground Terminal')
  if (!grounds.length) throw Error('Missing ground')
  for (const g of grounds) join(pin(g, 0), pin(grounds[0], 0))
  const ground = find(pin(grounds[0], 0)),
    branches = used.filter((o) => o.kind !== 'Ground Terminal')
  for (const o of branches) {
    if (has(pending, o.kind)) throw Error('Unsupported · ' + o.name)
    if (pins(o).some((t) => !wired.has(t))) throw Error('Open terminal · ' + o.name)
  }
  const supplies = branches.filter((o) => has(sources, o.kind))
  if (!supplies.length) throw Error('Missing source')
  if (supplies.length > 1 && supplies.some((o) => o.kind === 'AC Power Supply'))
    throw Error('Unsupported AC network')
  const index = new Map<string, number>()
  for (const t of wired) {
    const root = find(t)
    if (root !== ground && !index.has(root)) index.set(root, index.size)
  }
  const at = (o: Item, i: number) => index.get(find(pin(o, i))) ?? -1
  const n = index.size + supplies.length,
    R = new Map<string, number>()
  function matrix(scales: number[], probe?: Component) {
    const m = Array.from({ length: n }, () => Array<number>(n + 1).fill(0))
    function add(i: number, j: number, v: number) {
      if (i >= 0 && j >= 0) m[i][j] += v
    }
    for (const o of branches) {
      const a = at(o, 0),
        b = at(o, 1),
        p = o.electric,
        k = o.kind,
        s = supplies.indexOf(o)
      if (s >= 0) {
        if (a === b) throw Error('Short circuit · ' + o.name)
        const row = s + index.size
        add(a, row, 1)
        add(b, row, -1)
        add(row, a, 1)
        add(row, b, -1)
        add(row, n, c.isolated ? 0 : p.voltage * scales[s])
        continue
      }
      let r = p.resistance
      if (has(switches, k) || has(protection, k)) r = conducting(o, coils, trips) ? 1e-5 : 1e12
      if (k === 'Ammeter' || k === 'Terminal Block') r = 1e-5
      else if (has(meters, k)) r = 1e12
      if (!(r > 0 && Number.isFinite(r))) throw Error('Invalid resistance · ' + o.name)
      R.set(o.id, r)
      add(a, a, 1 / r)
      add(b, b, 1 / r)
      add(a, b, -1 / r)
      add(b, a, -1 / r)
    }
    if (probe) {
      add(at(probe, 0), n, 1)
      add(at(probe, 1), n, -1)
    }
    return solveMatrix(m)
  }
  const scales = supplies.map(() => 1)
  let x = matrix(scales)
  for (const [i, o] of supplies.entries()) {
    const current = Math.abs(x[index.size + i])
    if (current > o.electric.limit && !c.isolated) {
      if (supplies.length > 1) throw Error('Source limit · ' + o.name)
      scales[i] = o.electric.limit / current
      x = matrix(scales)
    }
  }
  for (const t of wired) voltages.set(t, x[index.get(find(t)) ?? -1] ?? 0)
  let total = 0
  for (const o of branches) {
    const v = voltages.get(pin(o, 0))! - voltages.get(pin(o, 1))!,
      s = supplies.indexOf(o)
    let r = R.get(o.id) ?? 0
    const i = s >= 0 ? x[index.size + s] : v / r,
      w = v * i
    if (s < 0) total += w
    if (c.isolated && ['Ohmmeter', 'Multimeter'].includes(o.kind)) {
      const y = matrix(scales, o)
      r = (y[at(o, 0)] ?? 0) - (y[at(o, 1)] ?? 0)
    }
    const active = has(relays, o.kind) ? Math.abs(v) >= 0.7 * o.electric.voltage : Math.abs(i) > 1e-7
    readings.set(o.id, { v, i, w, r, active })
  }
  const first = readings.get(supplies[0].id)!,
    voltage = Math.abs(first.v),
    current = Math.abs(first.i)
  if (voltage < 1e-3 && current > 1 && !c.isolated) throw Error('Short circuit · ' + supplies[0].name)
  return {
    readings,
    voltages,
    total,
    voltage,
    current,
    open: current < 1e-7,
    equivalent: current > 1e-7 && supplies.length === 1 ? voltage / current : 0,
  }
}
export type Result = ReturnType<typeof circuit>
