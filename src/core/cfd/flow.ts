import { check, finite } from '../numerical/scalar'
import { domain, type Config } from './model'
import { poisson } from './projection'
export const flux = (a: number, b: number, speed: number, central = false) =>
  speed * (central ? (a + b) / 2 : speed >= 0 ? a : b)
export const cfl = (u: number, h: number, dt: number) => (Math.abs(u) * dt) / h
export function flow(c: Config, verticalSource?: (north: number, south: number) => number) {
  const g = domain(c),
    { cells, mask, s, N, dx, dy, inlet, outlet, lid, U } = g,
    { rho, mu, depth, ny } = c,
    nu = mu / rho,
    pressure = poisson(g)
  const left = new Set(inlet),
    right = new Set(outlet)
  const arr = () => new Float64Array(N),
    p = arr(),
    u = arr(),
    v = arr(),
    a = arr(),
    b = arr(),
    scalar = arr(),
    next = arr()
  const central = c.scheme === 'Central',
    uf = arr(),
    vf = arr()
  const rot = cells.filter(
    (k) =>
      Math.abs(((k % s) - 0.5) * dx - c.L * c.cx) < dx &&
      Math.abs((Math.floor(k / s) - 0.5) * dy - c.H * c.cy) < c.diameter / 2,
  )
  const drive = c.thrust / (Math.max(1, rot.length) * dx * dy * depth * rho)
  for (const k of rot) {
    if (c.example === 15) vf[k] = -drive
    if (c.example === 16) uf[k] = -drive
  }
  for (const k of cells) {
    if (mask[k - 1]) u[k] = c.initial
    scalar[k] = c.scalar
  }
  for (const k of inlet) u[k] = U
  const div = (k: number) => (u[k + 1] - u[k]) / dx + (v[k + s] - v[k]) / dy
  let time = 0
  function step(
    cap = c.dt,
    retries = 0,
  ): {
    time: number
    dt: number
    maxCFL: number
    input: number
    output: number
    imbalance: number
    local: number
    change: number
    iterations: number
    pressureResidual: number
  } {
    let umax = U,
      vmax = 0
    for (const k of cells) {
      umax = Math.max(umax, Math.abs(u[k]), Math.abs(u[k + 1]))
      vmax = Math.max(vmax, Math.abs(v[k]))
    }
    const rate = umax / dx + vmax / dy,
      diff = 2 * Math.max(nu, c.diffusion) * (1 / dx ** 2 + 1 / dy ** 2),
      dt = c.adaptive ? Math.min(cap, 0.55 / (rate + diff)) : cap
    check(dt > 0 && dt * (rate + diff) <= 0.9, 'EXCESSIVE CFL OR DIFFUSION')
    if (central) check(Math.max(umax * dx, vmax * dy) <= 2 * nu, 'CENTRAL CELL PECLET')
    for (const k of inlet) a[k] = U
    for (const k of cells) {
      if (mask[k - 1]) {
        const z = u[k],
          w = u[k - 1],
          e = u[k + 1]
        const south = mask[k - s] && mask[k - s - 1] ? u[k - s] : k < 2 * s && c.slip ? z : -z
        const north =
          mask[k + s] && mask[k + s - 1]
            ? u[k + s]
            : k >= ny * s
              ? lid
                ? 2 * U - z
                : c.slip
                  ? z
                  : -z
              : -z
        const adv =
          (flux(z, e, (z + e) / 2, central) - flux(w, z, (w + z) / 2, central)) / dx +
          (flux(z, north, (v[k + s] + v[k + s - 1]) / 2, central) -
            flux(south, z, (v[k] + v[k - 1]) / 2, central)) /
            dy
        a[k] =
          z + dt * (nu * ((e + w - 2 * z) / dx ** 2 + (north + south - 2 * z) / dy ** 2) - adv + uf[k])
      }
      if (mask[k - s]) {
        const z = v[k],
          south = v[k - s],
          north = v[k + s]
        const w = mask[k - 1] && mask[k - s - 1] ? v[k - 1] : -z,
          e = mask[k + 1] && mask[k - s + 1] ? v[k + 1] : right.has(k) ? z : -z
        const adv =
          (flux(z, e, (u[k + 1] + u[k + 1 - s]) / 2, central) -
            flux(w, z, (u[k] + u[k - s]) / 2, central)) /
            dx +
          (flux(z, north, (z + north) / 2, central) - flux(south, z, (z + south) / 2, central)) / dy
        b[k] =
          z +
          dt *
            (nu * ((e + w - 2 * z) / dx ** 2 + (north + south - 2 * z) / dy ** 2) -
              adv +
              vf[k] +
              (verticalSource?.(k, k - s) ?? 0) -
              c.gravity)
      }
    }
    for (const k of outlet) a[k + 1] = a[k]
    const report = pressure.project(a, b, p, dt, rho, c.tolerance, c.max)
    let corrected = 0
    for (const k of cells)
      corrected = Math.max(
        corrected,
        dt *
          (Math.max(Math.abs(a[k]), Math.abs(a[k + 1])) / dx +
            Math.max(Math.abs(b[k]), Math.abs(b[k + s])) / dy +
            diff),
      )
    if (corrected > 1 && c.adaptive && retries < 10) return step(dt / 2, retries + 1)
    let change = 0
    for (const k of cells) change = Math.max(change, Math.abs(a[k] - u[k]), Math.abs(b[k] - v[k]))
    u.set(a)
    v.set(b)
    let local = 0,
      maxCFL = 0
    for (const k of cells) {
      local = Math.max(local, Math.abs(div(k)))
      maxCFL = Math.max(
        maxCFL,
        dt *
          (Math.max(Math.abs(u[k]), Math.abs(u[k + 1])) / dx +
            Math.max(Math.abs(v[k]), Math.abs(v[k + s])) / dy),
      )
      const z = scalar[k],
        w = mask[k - 1] ? scalar[k - 1] : left.has(k) ? c.inletScalar : z,
        e = mask[k + 1] ? scalar[k + 1] : z,
        n = mask[k + s] ? scalar[k + s] : z,
        l = mask[k - s] ? scalar[k - s] : z
      const adv =
        (flux(z, e, u[k + 1]) - flux(w, z, u[k])) / dx + (flux(z, n, v[k + s]) - flux(l, z, v[k])) / dy
      next[k] = finite(
        z +
          dt * (c.source - adv + c.diffusion * ((e + w - 2 * z) / dx ** 2 + (n + l - 2 * z) / dy ** 2)),
      )
    }
    check(maxCFL + dt * diff <= 1, 'CORRECTED CFL LIMIT')
    scalar.set(next)
    time += dt
    const input = U * inlet.length * dy * depth * rho,
      output = outlet.reduce((t, k) => t + u[k + 1], 0) * dy * depth * rho,
      imbalance = input - output
    check(
      local <= c.tolerance * 5 && Math.abs(imbalance) <= c.tolerance * c.L * c.H * depth * rho * 5,
      'MASS CONSERVATION',
    )
    check(Number.isFinite(change) && change < 1e5, 'DIVERGED')
    return { ...report, time, dt, maxCFL, input, output, imbalance, local, change }
  }
  return { step, g, p, u, v, scalar, bytes: pressure.bytes + N * 8 * 9 }
}
export type Flow = ReturnType<typeof flow>
