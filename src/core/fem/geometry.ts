import { check, count, type M, type V } from '../numerical/scalar'
import { grid } from '../numerical/mesh'
import { type Mesh, type Config, properties, dofs, xyz } from './model'
export function geometry(c: Config): Mesh {
  properties(c)
  const { example: i, L, H, n, F, M, q, radius: R } = c
  count(n, 500)
  if (c.custom) return structuredClone(c.custom)
  const nodes: M = [],
    elements: M = [],
    loads: M = [],
    locks: M = []
  let kind: Mesh['kind'] = 'Bar'
  function line() {
    for (let j = 0; j <= n; j++) {
      nodes.push([(L * j) / n, 0, 0])
      if (j) elements.push([j - 1, j])
    }
  }
  if ([2, 19].includes(i)) {
    kind = 'Truss'
    nodes.push([0, 0, 0], [L, 0, 0], [L / 2, H, 0])
    elements.push([0, 1], [0, 2], [1, 2])
    locks.push([0, 0, 0], [0, 1, 0], [1, 1, 0])
    loads.push([2, 1, F])
  } else if (i === 3) {
    kind = 'Space'
    nodes.push([0, 0, 0], [L, 0, 0], [L / 2, 0, L], [L / 2, H, L / 3])
    for (let j = 0; j < 3; j++) {
      elements.push([j, 3])
      for (let k = 0; k < 3; k++) locks.push([j, k, 0])
    }
    loads.push([3, 1, F])
  } else if ([7, 17, 18].includes(i)) {
    kind = 'Frame'
    nodes.push([0, 0, 0], [0, H, 0], [L / 2, H, 0], [L, H, 0], [L, 0, 0])
    elements.push([0, 1], [1, 2], [2, 3], [3, 4])
    for (const j of [0, 4]) for (let k = 0; k < 3; k++) locks.push([j, k, 0])
    loads.push([2, 1, F], [2, 2, M])
  } else if ([4, 5, 6, 14, 20, 25].includes(i)) {
    kind = 'Frame'
    line()
    locks.push([0, 0, 0], [0, 1, 0])
    if (i === 5 || i === 6) {
      check(n % (i === 5 ? 2 : 4) === 0, 'USE EVEN SPANS')
      locks.push([n, 1, 0])
      if (i === 6) locks.push([n / 2, 1, 0])
    } else locks.push([0, 2, 0])
    loads.push([i === 5 ? n / 2 : i === 6 ? n / 4 : n, 1, F], [n, 2, M])
  } else if ([8, 9, 10, 22, 23].includes(i)) {
    kind = i === 10 ? 'Solid' : i === 23 ? 'Strain' : 'Stress'
    count(n, i === 10 ? 6 : 18)
    if (i === 8) {
      check(R < Math.min(L, H) / 2, 'HOLE RADIUS')
      const N = 8 * n
      for (let j = 0; j <= n; j++)
        for (let k = 0; k < N; k++) {
          const t = (k * 2 * Math.PI) / N,
            dx = (Math.cos(t) * L) / 2,
            dy = (Math.sin(t) * H) / 2,
            outer = 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))),
            s = ((1 - j / n) * R) / Math.hypot(dx, dy) + (j / n) * outer
          nodes.push([L / 2 + s * dx, H / 2 + s * dy, 0])
          const a = j * N + k,
            b = j * N + ((k + 1) % N)
          if (j < n) elements.push([a, a + N, b + N], [a, b + N, b])
        }
    } else {
      const g = grid(n, n, i === 10 ? n : 0),
        map = new Map<number, number>()
      function id(j: number) {
        const [x, y, z] = g.nodes[j]
        if (!map.has(j)) {
          map.set(j, nodes.length)
          nodes.push([x * L, y * H, z * c.thickness])
        }
        return map.get(j)!
      }
      for (const e of g.elements) {
        const [x, y] = g.nodes[e[0]]
        if (i === 9 && x >= 0.5 && y >= 0.5) continue
        const [a, b, d, h, u, v, w, t] = e.map(id)
        if (i === 10)
          for (const [p, r] of [
            [b, d],
            [d, h],
            [h, t],
            [t, u],
            [u, v],
            [v, b],
          ])
            elements.push([a, p, r, w])
        else elements.push([a, b, d], [a, d, h])
      }
    }
    const dim = kind === 'Solid' ? 3 : 2
    const edge = nodes.flatMap((p, j) => (Math.abs(p[0] - L) < 1e-10 * L ? [j] : []))
    nodes.forEach(([x], j) => {
      if (Math.abs(x) < 1e-10 * L) for (let k = 0; k < dim; k++) locks.push([j, k, 0])
    })
    // Integrate constant end traction over each boundary simplex.
    const weights = new Map<number, number>()
    for (const e of elements) {
      const face = e.filter((j) => edge.includes(j))
      if (face.length !== dim) continue
      const [[, y, z], [, Y, Z], [, y2, z2] = [0, 0, 0]] = face.map((j) => nodes[j])
      const area =
        dim === 2 ? Math.abs(y - Y) * c.thickness : Math.abs((Y - y) * (z2 - z) - (Z - z) * (y2 - y)) / 2
      for (const j of face) weights.set(j, (weights.get(j) ?? 0) + area / dim)
    }
    const total = [...weights.values()].reduce((a, b) => a + b, 0)
    check(total > 0, 'NO END FACE')
    weights.forEach((w, j) => {
      loads.push([j, i === 9 ? 1 : 0, (F * w) / total])
      if (c.pressure) loads.push([j, 0, -c.pressure * w])
    })
  } else {
    line()
    locks.push([0, 0, 0])
    loads.push([n, 0, F])
  }
  const m = { nodes, elements, kind, locks, loads }
  const d = dofs[kind]
  check(!q || kind === 'Frame', 'LINE LOAD REQUIRES FRAME')
  check(!c.pressure || ['Stress', 'Strain', 'Solid'].includes(kind), 'PRESSURE REQUIRES FACE')
  if (c.support !== 'Default') {
    locks.length = 0
    if (c.support !== 'Free') {
      const ends = c.support === 'Both fixed' ? [0, L] : [0]
      nodes.forEach(([x], j) => {
        if (ends.some((v) => Math.abs(x - v) < 1e-10 * L))
          for (let k = 0; k < (c.support === 'Pinned' ? xyz(m) : d); k++) locks.push([j, k, 0])
      })
    }
  }
  if (c.prescribed !== undefined) locks.push([nodes.length - 1, 0, c.prescribed])
  return m
}
export function importMesh(mesh: Mesh, scale: number, offset: V): Mesh {
  check(scale > 0 && offset.length === 3)
  return { ...mesh, nodes: mesh.nodes.map((p) => p.map((x, i) => x * scale + offset[i])) }
}
