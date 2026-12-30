import { z } from 'zod'

// Engineering input units are explicit here. Conversion to SI occurs at assembly.
export const shapes = ['hole', 'neck', 'strip'] as const
export const grids = [
  [36, 12],
  [54, 18],
  [78, 26],
] as const
export const metals = {
  copper: { rho20: 17.2, coefficient: 0.0039, k: 390, E: 110, nu: 0.34, expansion: 17, density: 8960 },
  aluminum: { rho20: 28.2, coefficient: 0.004, k: 230, E: 70, nu: 0.33, expansion: 23, density: 2700 },
}
export const settings = z
  .object({
    shape: z.enum(shapes),
    length: z.number().min(1).max(2000),
    width: z.number().min(1).max(1000),
    thickness: z.number().min(0.001).max(50),
    opening: z.number().positive().max(1000),
    resolution: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    material: z.enum(['copper', 'aluminum', 'custom']),
    rho20: z.number().min(0.01).max(1e6),
    coefficient: z.number().min(-0.01).max(0.02),
    k: z.number().min(0.01).max(5000),
    E: z.number().min(0.01).max(2000),
    nu: z.number().gt(-1).lt(0.5),
    expansion: z.number().min(-100).max(1000),
    density: z.number().positive().max(50000),
    drive: z.enum(['current', 'voltage']),
    amps: z.number().min(0).max(1e5),
    millivolts: z.number().min(0).max(1e6),
    ambient: z.number().min(-50).max(180),
    h: z.number().min(0).max(1e5),
    cooled: z.boolean(),
  })
  .strict()
  .transform((c) => (c.material === 'custom' ? c : { ...c, ...metals[c.material] }))
export type Settings = z.infer<typeof settings>
export function preset(shape: Settings['shape']): Settings {
  return settings.parse({
    shape,
    length: 120,
    width: 40,
    thickness: 0.5,
    opening: 18,
    resolution: 1,
    material: 'copper',
    ...metals.copper,
    drive: 'current',
    amps: 210,
    millivolts: 25,
    ambient: 20,
    h: 18,
    cooled: false,
  })
}
export const config = z.object({
  version: z.literal(1).default(1),
  model: settings.default(() => preset('hole')),
  baseline: settings.optional(),
})
export type Config = z.infer<typeof config>
export const errorCodes = [
  'INPUT',
  'GEOMETRY',
  'RESOLUTION',
  'COOLING',
  'TEMPERATURE',
  'PIVOT',
  'BALANCE',
  'CONVERGENCE',
  'TIMEOUT',
  'WORKER',
  'IMPORT',
] as const
export type Issue = (typeof errorCodes)[number]
export function requireModel(value: unknown, issue: Issue): asserts value {
  if (!value) throw Error(issue)
}
