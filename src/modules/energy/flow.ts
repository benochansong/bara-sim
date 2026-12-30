import type { Item } from '../../core/project/model'
// Lossless linear bus-angle approximation. Local feeder losses are settled separately.
export function topology(buses: Set<string>, items: Item[], warn: (s: string) => void) {
  const root = new Map([...buses].map((k) => [k, k])),
    lines: Item[] = []
  for (const o of items) {
    const u = o.power!
    if (u.role !== 'Tie' || !u.enabled) continue
    const a = root.get(u.bus),
      b = root.get(u.to)
    if (!a || !b || u.bus === u.to) {
      warn('Invalid bus tie')
      continue
    }
    if (a !== b) for (const [k, v] of root) if (v === b) root.set(k, a)
    lines.push(o)
  }
  return { root, lines }
}
export function dcFlow(
  lines: Item[],
  injection: Map<string, number>,
  values: Map<string, Record<string, number>>,
  warn: (s: string) => void,
) {
  if (!lines.length) return
  const buses = [...new Set(lines.flatMap((o) => [o.power!.bus, o.power!.to]))]
  if (buses.length > 64) {
    warn('DC bus limit · 64')
    return
  }
  const n = buses.length - 1,
    idx = (id: string) => buses.indexOf(id) - 1
  const A = buses.slice(1).map((k) => {
    const row = new Float64Array(n + 1)
    row[n] = injection.get(k) ?? 0
    return row
  })
  for (const o of lines) {
    const { bus, to, primaryV, reactance } = o.power!,
      b = primaryV ** 2 / 1000 / reactance,
      i = idx(bus),
      j = idx(to)
    if (i >= 0) A[i][i] += b
    if (j >= 0) A[j][j] += b
    if (i >= 0 && j >= 0) {
      A[i][j] -= b
      A[j][i] -= b
    }
  }
  for (let j = 0; j < n; j++) {
    const pivot = A[j][j]
    if (!(pivot > 1e-12)) {
      warn('DC solve failed')
      return
    }
    for (let k = j; k <= n; k++) A[j][k] /= pivot
    for (let i = 0; i < n; i++)
      if (i !== j) {
        const f = A[i][j]
        for (let k = j; k <= n; k++) A[i][k] -= A[j][k] * f
      }
  }
  const angle = (id: string) => A[idx(id)]?.[n] ?? 0
  for (const id of buses)
    values.set(id, { 'Bus angle rad': angle(id), 'Injection kW': injection.get(id) ?? 0 })
  for (const o of lines) {
    const { bus, to, primaryV, reactance, lineKW } = o.power!,
      flow = ((angle(bus) - angle(to)) * primaryV ** 2) / 1000 / reactance
    if (!Number.isFinite(flow)) {
      warn('DC solve failed')
      return
    }
    if (Math.abs(flow) > lineKW) warn('Tie overload · dispatch unconstrained')
    values.set(o.id, { 'Transfer kW': flow, 'Loading %': lineKW ? (100 * Math.abs(flow)) / lineKW : 0 })
  }
}
