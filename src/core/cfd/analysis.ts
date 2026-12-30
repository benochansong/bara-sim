import { flow } from './flow'
import { profile, type Config } from './model'
import { output, integrateFaces, trace, type Field } from './post'
import { developed } from './profiles'
import { ach, duct } from '../../modules/building/calculations'
import { minimize } from '../numerical/design'
import { check, type M } from '../numerical/scalar'
export type Summary = Record<string, string | number | null | undefined>
export type Result = {
  version: string
  status: string
  summary: Summary
  field: Field
  history: M
  profile: M
  paths: M[]
  study: Summary[]
  ms: number
}
export function run(c: Config, progress: (i: number) => void = () => {}): Result {
  const t = performance.now(),
    { nx, ny, L, H, rho, mu, steps, depth, example } = c
  const history: M = [],
    paths: M[] = [],
    lines: M = [],
    study: Summary[] = []
  let summary: Summary = {},
    field: Field = { u: [], v: [], pressure: [], speed: [], mask: [], vorticity: [], scalar: [], Cp: [] }
  if (profile(example)) {
    const r = developed(c),
      h = (r.round ? H / 2 : H) / ny
    for (let j = 0; j < ny; j++) {
      const y = (j + 0.5) * h,
        u = r.rows[j].u,
        l = j ? r.rows[j - 1].u : r.round ? u : -u,
        b = j < ny - 1 ? r.rows[j + 1].u : 2 * r.wall - u
      lines.push([y, u, r.rows[j].exact])
      for (let i = 0; i < nx; i++) {
        field.u.push(u)
        field.v.push(0)
        field.mask.push(1)
        field.speed.push(Math.abs(u))
        field.vorticity.push((l - b) / (2 * h))
        field.pressure.push(c.reference + r.drop * (1 - (i + 0.5) / nx))
      }
    }
    const { rows, ...other } = r
    summary = {
      ...other,
      round: r.round ? 'axisymmetric r ≥ 0' : 'plane',
      inlet: r.flow * rho,
      outlet: r.flow * rho,
      imbalance: 0,
      Re: r.Re,
    }
    if (example === 20) {
      const required = r.flow
      check(required > 0, 'POSITIVE FLOW REQUIRED')
      const solve = (D: number) => developed({ ...c, H: D, gradient: c.gradient * (H / D) ** 4 })
      const best = minimize(
        (d) => {
          const s = solve(d)
          study.push({ D: d, drop: s.drop, flow: s.flow, Re: s.Re })
          return s.drop
        },
        0.6 * H,
        1.5 * H,
        1e-8,
        7,
        (d) => solve(d).Re < 2000,
        'Grid',
      )
      summary.bestSampleDiameter = best.solution
    }
  } else {
    const f = flow(c),
      { s, dx, dy, cells, mask, U, inlet, outlet, lid } = f.g
    const mid = (Math.floor(ny / 2) + 1) * s + Math.floor(nx / 2) + 1,
      center = mask[mid] ? mid : cells[Math.floor(cells.length / 2)]
    for (let i = 1; i <= 12; i++) paths.push([[0.5, (i * ny) / 13]])
    let r: ReturnType<typeof f.step> | undefined
    const every = Math.ceil(steps / 200)
    for (let i = 1; i <= steps; i++) {
      try {
        r = f.step()
      } catch (e) {
        throw Error(String(e) + ' · last valid step ' + (i - 1))
      }
      if (i % every === 0 || i === 1 || i === steps) {
        history.push([
          r.time,
          r.change,
          r.local,
          r.imbalance,
          r.pressureResidual,
          (f.u[center] + f.u[center + 1]) / 2,
          f.p[center] + c.reference,
          r.maxCFL,
        ])
        progress(Math.round((100 * i) / steps))
      }
      if (!lid && i <= 800) {
        const data = output(f, c).data
        for (const path of paths) {
          const [x, y] = path.at(-1)!
          const part = trace(data, nx, ny, x, y, dx, dy, r.dt, 2, false)
          if (part.length === 2) path.push(part[1])
        }
      }
    }
    const out = output(f, c)
    field = out.data
    const meanP = (a: number[]) => a.reduce((v, k) => v + f.p[k], 0) / a.length + c.reference
    const flowRate = r!.input / rho
    summary = {
      ...r,
      probeI: (center % s) - 1,
      probeJ: Math.floor(center / s) - 1,
      cells: cells.length,
      bytes: f.bytes,
      aspect: f.g.aspect,
      average: out.avg,
      peak: Math.max(...field.speed),
      Re: (rho * U * ([5, 6, 13, 14].includes(example) ? c.diameter : H)) / mu,
      flowRate,
    }
    if (!lid) {
      summary.inletPa = meanP(inlet)
      summary.outletPa = meanP(outlet)
      summary.drop = summary.inletPa - summary.outletPa
      if ([3, 9, 10, 11, 12].includes(example)) {
        summary.ductReferencePa = duct(flowRate, H, depth, L).drop
        summary.ACH = ach(flowRate, cells.length * dx * dy * depth)
      }
    }
    if ([5, 6, 13, 14].includes(example)) Object.assign(summary, integrateFaces(f, c))
    for (let j = 1; j <= ny; j++) {
      const k = j * s + Math.ceil(nx / 2)
      if (mask[k]) lines.push([(j - 0.5) * dy, (f.u[k] + f.u[k + 1]) / 2])
    }
  }
  for (const a of Object.values(field)) check(a.every(Number.isFinite), 'NUMERICAL FAILURE')
  return {
    status: profile(example) ? 'CONVERGED' : 'COMPLETED',
    version: '1.0',
    field,
    summary,
    history,
    paths,
    study,
    profile: lines,
    ms: performance.now() - t,
  }
}
export function analyze(c: Config, task: string, progress: (i: number) => void) {
  const r = run(c, (i) => progress(task === 'solve' ? i : Math.round(i / 4)))
  if (task !== 'solve') {
    const variants = task === 'grid' ? [0.5, 1, 1.5] : [0.75, 1, 1.25]
    r.study = variants.map((f, i) => {
      const job =
        task === 'grid'
          ? { ...c, nx: Math.round(c.nx * f), ny: Math.round(c.ny * f) }
          : { ...c, [task]: f * c[task as 'mu' | 'speed' | 'dt'] }
      const v = f === 1 ? r : run(job)
      progress(25 * (i + 2))
      const { average, maximum, peak, drop, imbalance, local, error, Cd, CL, time } = v.summary
      return {
        factor: f,
        nx: job.nx,
        ny: job.ny,
        average,
        maximum: maximum ?? peak,
        drop,
        imbalance,
        local,
        error,
        Cd,
        CL,
        time,
        ms: v.ms,
      }
    })
  }
  return r
}
