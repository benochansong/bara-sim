import { z } from 'zod'
import { defaults } from '../multiphysics/schema'
import { check } from '../numerical/scalar'
const v = z.array(z.number()).min(1).max(12),
  rows = z.array(v).max(5000)
export const meshSchema = z.object({
  kind: z.enum(['Bar', 'Truss', 'Space', 'Frame', 'Stress', 'Strain', 'Solid']),
  nodes: rows,
  elements: rows,
  loads: rows,
  locks: rows,
  deltaTByElement: z.array(z.number()).max(5000).optional(),
})
export type Mesh = z.infer<typeof meshSchema>
export const dofs = { Bar: 1, Truss: 2, Space: 3, Frame: 3, Stress: 2, Strain: 2, Solid: 3 }
export const xyz = (m: Mesh) => (m.kind === 'Frame' ? 2 : dofs[m.kind])
export const names = [
  'Single Bar Tension',
  'Multi-Element Bar',
  'Two-Dimensional Truss',
  'Three-Dimensional Truss',
  'Cantilever Beam',
  'Simply Supported Beam',
  'Continuous Beam',
  'Steel Portal Frame',
  'Plate with Circular Hole',
  'Mechanical Mounting Bracket',
  'Three-Dimensional Solid Block',
  'Circular Shaft Torsion',
  'Thermal Expansion',
  'Constrained Thermal Stress',
  'Beam Modal Analysis',
  'Mass Spring Dynamic Response',
  'Column Buckling Concept',
  'Conveyor Support Frame',
  'Industrial Robot Support Structure',
  'Solar Panel Mounting Structure',
  'Mesh Convergence Benchmark',
  'Structural Design Optimization',
  'Plane Stress',
  'Plane Strain',
  'Axial Compression',
  'Uniform Beam Load',
]
export const koNames =
  '단일_봉_인장 다중_봉 2D_트러스 3D_트러스 외팔보 단순지지보 연속보 강재_라멘 원공판 장착_브래킷 솔리드_블록 원형축_비틀림 열팽창 구속_열응력 보_모드해석 스프링_동적응답 기둥_좌굴 컨베이어_지지대 로봇_지지대 태양광_구조물 메시_수렴 구조_최적화 평면응력 평면변형률 축압축 등분포_보'
    .split(' ')
    .map((s) => s.replaceAll('_', ' '))
export const grades = [
  'Structural Steel',
  'Carbon Steel',
  'Stainless Steel',
  'Aluminum Alloy',
  'Copper',
  'Titanium Alloy',
  'Cast Iron',
  'ABS Plastic',
  'Nylon',
  'Custom',
]
export function grade(i: number) {
  const x = defaults[[0, 0, 1, 2, 3, 4, 0, 0, 0, 0][i]]
  return {
    grade: i,
    E: [200, 200, 193, 70, 110, 116, 110, 2.1, 2.5, 200][i] * 1e9,
    rho: ({ 6: 7200, 7: 1050, 8: 1150 } as Record<number, number>)[i] ?? x.density,
    nu: [0.3, 0.3, 0.29, 0.33, 0.34, 0.34, 0.26, 0.36, 0.39, 0.3][i],
    alpha: ([11, 90, 90][i - 6] ?? x.alphaMicro) * 1e-6,
    yieldPa: [250, 300, 210, 240, 70, 800, 0, 0, 0, 0][i] * 1e6,
  }
}
export const config = z.object({
  version: z.literal(1).default(1),
  example: z
    .int()
    .min(0)
    .max(names.length - 1)
    .default(0),
  grade: z.int().min(0).max(9).default(0),
  E: z.number().default(2e11),
  rho: z.number().default(7850),
  nu: z.number().default(0.3),
  alpha: z.number().default(0.000012),
  yieldPa: z.number().default(250e6),
  L: z.number().default(2),
  H: z.number().default(1),
  A: z.number().default(0.001),
  I: z.number().default(0.000008),
  depth: z.number().default(0.1),
  thickness: z.number().default(0.01),
  radius: z.number().default(0.15),
  n: z.number().default(1),
  F: z.number().default(10000),
  M: z.number().default(0),
  q: z.number().default(0),
  pressure: z.number().default(0),
  gravity: z.number().default(0),
  deltaT: z.number().default(0),
  factor: z.number().default(1),
  support: z.enum(['Default', 'Fixed', 'Pinned', 'Both fixed', 'Free']).default('Default'),
  prescribed: z.number().optional(),
  extraLoads: rows.default([]),
  extraLocks: rows.default([]),
  custom: meshSchema.optional(),
  method: z.enum(['Auto', 'Direct', 'CG', 'BiCGSTAB', 'GMRES']).default('Auto'),
  tol: z.number().default(1e-9),
  max: z.number().default(2000),
  modes: z.boolean().default(false),
  scale: z.number().default(100),
  effective: z.number().default(1),
  mass: z.number().default(1),
  spring: z.number().default(100),
  damping: z.number().default(0.3),
  frequency: z.number().default(1),
  limit: z.number().default(0.002),
  source: z.string().max(256).default(''),
  archive: z.string().max(1500000).optional(),
})
export type Config = z.infer<typeof config>
export function preset(i: number) {
  const options: Partial<Config>[] = [
    {},
    { n: 8 },
    { F: -1000 },
    { F: -1000 },
    { n: 8, F: -1000 },
    { L: 4, n: 12, F: -2000 },
    { n: 12, L: 4, F: -1000 },
    { F: -1000 },
    { n: 3, F: 10000 },
    { n: 4, F: -1000 },
    { n: 2 },
    { M: 100, radius: 0.025, F: 0 },
    { F: 0, deltaT: 50 },
    { F: 0, deltaT: 50, support: 'Both fixed' },
    { n: 10, F: -1000, modes: true },
    { F: 1 },
    { I: 1e-6, F: -1000 },
    { L: 3, H: 1.2, F: -3000 },
    { H: 1.6, F: -5000, M: 600 },
    { H: 0.6, L: 3, F: -500 },
    { n: 3, F: 0, q: -1000 },
    { n: 4 },
    { n: 4 },
    { n: 4 },
    { F: -10000 },
    { n: 8, F: 0, q: -1000 },
  ]
  return config.parse({ example: i, ...options[i] })
}
export function properties(c: Config) {
  check(c.E > 0 && c.rho > 0 && c.nu > -1 && c.nu < 0.5 && c.yieldPa >= 0, 'INVALID MATERIAL')
  check(
    [c.L, c.H, c.A, c.I, c.depth, c.thickness, c.radius].every((x) => x > 0),
    'INVALID GEOMETRY',
  )
  return { G: c.E / (2 * (1 + c.nu)), K: c.E / (3 * (1 - 2 * c.nu)) }
}
