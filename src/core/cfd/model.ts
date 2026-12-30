import { z } from 'zod'
import { defaults } from '../multiphysics/schema'
import { check, count } from '../numerical/scalar'
export const names = [
  'Basic Couette Flow',
  'Plane Poiseuille Flow',
  'Circular Pipe Flow Reference',
  'Two-Dimensional Channel Flow',
  'Lid-Driven Cavity',
  'Flow Around Cylinder',
  'Rectangular Obstacle',
  'Backward-Facing Step',
  'Pipe Elbow Flow',
  'Duct Expansion Flow',
  'Office Ventilation',
  'Industrial Factory Airflow',
  'Data Center Airflow',
  'Simplified Vehicle Aerodynamics',
  'NACA 0012 Airfoil',
  'eVTOL Rotor Source',
  'Wind Turbine Wake',
  'Passive Scalar Transport',
  'CFD to FEM Pressure Transfer',
  'Mesh Convergence Benchmark',
  'Fluid Design Optimization',
  'Integrated Multiphysics Flow',
]
export const korean =
  '쿠에트_유동 평판_포아죄유_유동 원형_배관_기준 2차원_채널 뚜껑_구동_공동 원기둥_주위_유동 사각_장애물 후향_계단 배관_굴곡 덕트_확장 사무실_환기 공장_기류 데이터센터_기류 간략_차량_단면 NACA_0012_익형 수직이착륙_운동량원 풍력_후류 수동_스칼라 CFD_FEM_압력_전달 격자_수렴 유체_설계_최적화 통합_다중물리_유동'
    .split(' ')
    .map((s) => s.replaceAll('_', ' '))
export const fluids = [
  'Air',
  'Water',
  'Hydraulic Oil',
  'Engine Oil',
  'Glycol mixture',
  'Seawater',
  'Custom',
]
export function material(i: number) {
  const ref = defaults[[13, 12, 14][i]]
  return {
    fluid: i,
    rho: ref?.density ?? [870, 1040, 1025, 1][i - 3],
    mu: [0.000018, 0.001, 0.04, 0.12, 0.004, 0.0011, 0.01][i],
    cp: ref?.specificHeat ?? [2000, 3600, 3980, 1000][i - 3],
    conductivity: [0.026, 0.6, 0.13, 0.14, 0.4, 0.6, 0.025][i],
  }
}
export const config = z.object({
  version: z.literal(1).default(1),
  example: z.int().min(0).max(21).default(4),
  fluid: z.int().min(0).max(6).default(6),
  rho: z.number().default(1),
  mu: z.number().default(0.01),
  cp: z.number().default(1000),
  conductivity: z.number().default(0.025),
  nx: z.number().default(24),
  ny: z.number().default(24),
  L: z.number().default(1),
  H: z.number().default(1),
  depth: z.number().default(1),
  speed: z.number().default(1),
  reference: z.number().default(0),
  gradient: z.number().default(0),
  initial: z.number().default(0),
  massFlow: z.number().default(0),
  slip: z.boolean().default(false),
  gravity: z.number().default(0),
  cx: z.number().default(0.32),
  cy: z.number().default(0.5),
  diameter: z.number().default(0.25),
  angle: z.number().default(4),
  thrust: z.number().default(0.1),
  scheme: z.enum(['Upwind', 'Central']).default('Upwind'),
  steps: z.number().default(400),
  dt: z.number().default(0.01),
  adaptive: z.boolean().default(true),
  tolerance: z.number().default(1e-6),
  max: z.number().default(400),
  diffusion: z.number().default(0.001),
  scalar: z.number().default(0),
  inletScalar: z.number().default(1),
  source: z.number().default(0),
  origin: z.string().max(200).default(''),
  archive: z.string().max(1800000).optional(),
})
export type Config = z.infer<typeof config>
export function preset(i: number) {
  const water = material(1)
  if (i === 0) return config.parse({ ...water, example: i, L: 0.5, H: 0.1, nx: 40, ny: 20 })
  if ([1, 2, 19, 20].includes(i))
    return config.parse({
      ...water,
      example: i,
      L: 1,
      H: 0.01,
      gradient: i === 1 || i === 19 ? 100 : 20,
      ny: 32,
      speed: 0,
    })
  if (i === 4) return config.parse({})
  return config.parse({
    example: i,
    nx: 48,
    ny: 20,
    L: 2.4,
    steps: 100,
    mu: 0.0125,
    slip: [5, 13, 14, 15, 16].includes(i),
    diameter: i === 14 ? 0.8 : 0.3,
    ...([10, 11, 12].includes(i) ? { ...material(0), speed: 0.2, dt: 0.02 } : {}),
    ...(i === 17 ? { diffusion: 0.004 } : {}),
    ...(i === 8 ? { L: 1, nx: 30, ny: 30 } : {}),
    ...(i === 18 ? { reference: 1000 } : {}),
  })
}
export const profile = (i: number) => [0, 1, 2, 19, 20].includes(i)
export function validate(c: Config) {
  check(Number.isFinite(c.reference), 'MISSING PRESSURE REFERENCE')
  config.parse(c)
  count(c.nx, 160)
  count(c.ny, 128)
  count(c.max, 3000)
  count(c.steps, 10000)
  check(
    c.nx >= 6 && c.ny >= 6 && c.nx * c.ny <= 12000 && c.nx * c.ny * c.steps <= 2e7,
    'GRID / MEMORY LIMIT',
  )
  check(
    Math.min(c.L, c.H, c.depth, c.rho, c.mu, c.cp, c.conductivity, c.dt, c.diameter, c.tolerance) > 0 &&
      c.tolerance <= 0.001 &&
      c.diffusion >= 0,
    'INVALID PROPERTY',
  )
  check(
    c.speed >= 0 && c.massFlow >= 0 && c.gradient >= 0 && !(c.massFlow && c.speed),
    'CONFLICTING INLET',
  )
  check(c.example === 4 || profile(c.example) || c.speed + c.massFlow > 0, 'MISSING INLET')
  check(c.example !== 4 || (!c.massFlow && !c.slip), 'INVALID CAVITY')
  check(c.cx > 0 && c.cx < 1 && c.cy > 0 && c.cy < 1, 'OBSTACLE LOCATION')
}
export type TurbulenceModel = {
  name: string
  verified: boolean
  eddyViscosity: (strain: number, k: number, epsilon: number) => number
}
export function domain(c: Config) {
  validate(c)
  const { nx, ny, L, H, example: i, diameter: d } = c,
    s = nx + 2,
    N = s * (ny + 2),
    dx = L / nx,
    dy = H / ny,
    mask = new Uint8Array(N),
    cells: number[] = [],
    lid = i === 4,
    theta = (c.angle * Math.PI) / 180
  function blocked(X: number, Y: number) {
    const x = X - c.cx * L,
      y = Y - c.cy * H,
      u = X / L,
      v = Y / H
    switch (i) {
      case 5:
        return Math.hypot(x, y) < d / 2
      case 6:
      case 11:
        return Math.abs(x) < d * 0.5 && Math.abs(y) < d * 0.7
      case 7:
        return u < 0.28 && v < 0.42
      case 8:
        return (v > 0.35 && u < 0.65) || (v < 0.65 && u > 0.94)
      case 9:
        return u < 0.3 && Math.abs(v - 0.5) > 0.22
      case 12:
        return [0.35, 0.6, 0.8].some((a) => Math.abs(u - a) < 0.045 && Math.abs(v - 0.5) < 0.31)
      case 13:
        return (
          (Math.abs(x) < d && Math.abs(y) < 0.3 * d) ||
          (Math.abs(x) < d * 0.55 && y >= 0 && y < 0.65 * d)
        )
      case 14: {
        const a = (x * Math.cos(theta) - y * Math.sin(theta)) / d + 0.5,
          b = (y * Math.cos(theta) + x * Math.sin(theta)) / d
        return (
          a >= 0 &&
          a <= 1 &&
          Math.abs(b) <=
            0.6 *
              (0.2969 * Math.sqrt(a) - 0.126 * a - 0.3516 * a * a + 0.2843 * a ** 3 - 0.1015 * a ** 4)
        )
      }
      default:
        return false
    }
  }
  for (let j = 1; j <= ny; j++)
    for (let a = 1; a <= nx; a++) {
      const k = a + j * s
      if (!blocked(dx * (a - 0.5), dy * (j - 0.5))) {
        mask[k] = 1
        cells.push(k)
      }
    }
  check(cells.length > 0, 'EMPTY DOMAIN')
  if ([5, 6, 13, 14].includes(i)) check(cells.length < nx * ny, 'UNRESOLVED OBSTACLE')
  const seen = new Set([cells[0]])
  for (const k of seen) for (const h of [k - 1, k + 1, k - s, k + s]) if (mask[h]) seen.add(h)
  check(seen.size === cells.length, 'DISCONNECTED CELLS')
  const inlet = cells.filter(
      (k) => !lid && k % s === 1 && (i !== 10 || (Math.floor(k / s) - 0.5) / ny > 0.75),
    ),
    outlet = cells.filter(
      (k) => !lid && k % s === nx && (i !== 10 || (Math.floor(k / s) - 0.5) / ny < 0.25),
    )
  check(lid || (inlet.length && outlet.length), 'BLOCKED INLET / OUTLET')
  const U = c.massFlow ? c.massFlow / (inlet.length * dy * c.depth * c.rho) : c.speed
  return { s, N, dx, dy, mask, cells, lid, inlet, outlet, U, aspect: Math.max(dx / dy, dy / dx) }
}
export type Domain = ReturnType<typeof domain>
