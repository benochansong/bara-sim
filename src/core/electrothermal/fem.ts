import { preset, type Config, type Mesh } from '../fem/model'
import { grids, type Settings } from './model'
import type { Result } from './engine'

export type Restraint = 'free' | 'fixed'
export function toFEM(c: Settings, r: Result, restraint: Restraint): Config {
  const [nx, ny] = grids[c.resolution],
    L = c.length / 1000,
    H = c.width / 1000
  const nodes: number[][] = [],
    elements: number[][] = [],
    locks: number[][] = [],
    deltaTByElement: number[] = []
  const ids = new Map<number, number>()
  function node(i: number, j: number) {
    const key = i * (ny + 1) + j
    const found = ids.get(key)
    if (found !== undefined) return found
    const n = nodes.length
    ids.set(key, n)
    nodes.push([(L * i) / nx, (H * j) / ny, 0])
    if (restraint === 'fixed' && (i === 0 || i === nx)) locks.push([n, 0, 0])
    return n
  }
  for (const { i, j, T } of r.field) {
    const a = node(i, j),
      b = node(i + 1, j),
      d = node(i, j + 1),
      e = node(i + 1, j + 1)
    elements.push([a, b, e], [a, e, d])
    deltaTByElement.push(T - c.ambient, T - c.ambient)
  }
  // Restrain rigid motion while allowing transverse expansion at both ends.
  locks.push([node(0, 0), 1, 0])
  if (restraint === 'free') locks.push([node(0, 0), 0, 0], [node(nx, 0), 1, 0])
  const custom: Mesh = { kind: 'Stress', nodes, elements, loads: [], locks, deltaTByElement }
  return {
    ...preset(22),
    grade: 9,
    E: c.E * 1e9,
    rho: c.density,
    nu: c.nu,
    alpha: c.expansion * 1e-6,
    yieldPa: 0,
    L,
    H,
    thickness: c.thickness / 1000,
    F: 0,
    deltaT: 0,
    source:
      'DC · ' +
      nx +
      ' × ' +
      ny +
      ' · T₀ = ' +
      c.ambient +
      ' °C · ' +
      (restraint === 'free' ? 'XY + Y' : 'X ↔ X + Y'),
    custom,
  }
}
