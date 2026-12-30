import { grids, requireModel, type Settings } from './model'
export type Face = { a: number; b: number; area: number; spacing: number; axis: 'x' | 'y' }
export function grid(c: Settings) {
  const [nx, ny] = grids[c.resolution],
    L = c.length / 1000,
    W = c.width / 1000,
    t = c.thickness / 1000,
    dx = L / nx,
    dy = W / ny
  requireModel(L >= W && L <= 10 * W && t <= W * 0.25, 'GEOMETRY')
  requireModel(c.cooled || c.h > 0, 'COOLING')
  const opening = c.opening / 1000
  if (c.shape !== 'strip') {
    requireModel(opening < W, 'GEOMETRY')
    requireModel(
      c.shape === 'hole'
        ? opening >= 2 * Math.max(dx, dy) && W - opening >= 2 * dy
        : opening >= 2 * dy && W - opening >= 2 * dy,
      'RESOLUTION',
    )
  }
  const cells: { i: number; j: number; x: number; y: number }[] = [],
    edges: Face[] = [],
    left: number[] = [],
    right: number[] = []
  const index = new Int32Array(nx * ny).fill(-1)
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x = (i + 0.5) * dx,
        y = (j + 0.5) * dy
      if (
        c.shape === 'hole' &&
        Math.hypot((i + 0.5 - nx / 2) * dx, (j + 0.5 - ny / 2) * dy) < opening / 2
      )
        continue
      if (
        c.shape === 'neck' &&
        Math.abs(i + 0.5 - nx / 2) < nx / 6 &&
        Math.abs(j + 0.5 - ny / 2) * dy > opening / 2
      )
        continue
      const b = cells.length
      index[i * ny + j] = b
      cells.push({ i, j, x, y })
      if (i === 0) left.push(b)
      if (i === nx - 1) right.push(b)
      const west = index[(i - 1) * ny + j],
        south = index[i * ny + j - 1]
      if (i && west >= 0) edges.push({ a: west, b, area: t * dy, spacing: dx, axis: 'x' })
      if (j && south >= 0) edges.push({ a: south, b, area: t * dx, spacing: dy, axis: 'y' })
    }
  requireModel(c.shape === 'strip' || cells.length < nx * ny, 'RESOLUTION')
  return { cells, edges, index, left, right, nx, ny, dx, dy, t, volume: dx * dy * t }
}
export type Grid = ReturnType<typeof grid>
