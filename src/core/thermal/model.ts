import { z } from 'zod'
export const config = z.object({
  version: z.literal(1).default(1),
  kind: z.enum(['Cavity', 'Plate', 'Wall', 'Cooling', 'Exchanger']).default('Cavity'),
  L: z.number().default(0.04),
  H: z.number().default(0.04),
  depth: z.number().default(0.1),
  n: z.number().default(24),
  dt: z.number().default(0.02),
  steps: z.number().default(600),
  hot: z.number().default(30),
  cold: z.number().default(20),
  initial: z.number().default(25),
  rho: z.number().default(1.2),
  cp: z.number().default(1005),
  k: z.number().default(0.026),
  mu: z.number().default(1.8e-5),
  beta: z.number().default(0.00335),
  gravity: z.number().default(9.81),
  generation: z.number().default(0),
  h1: z.number().default(15),
  h2: z.number().default(8),
  area: z.number().default(1),
  mass: z.number().default(2),
  emissivity: z.number().default(0.8),
  power: z.number().default(0),
  UA: z.number().default(1500),
  hotFlow: z.number().default(0.5),
  coldFlow: z.number().default(0.4),
  parallel: z.boolean().default(false),
  layers: z
    .array(z.tuple([z.number(), z.number()]))
    .min(1)
    .max(20)
    .default([
      [0.1, 1.5],
      [0.05, 0.04],
    ]),
  archive: z.string().max(1500000).optional(),
})
export type Config = z.infer<typeof config>
export function preset(kind: Config['kind']) {
  if (kind === 'Plate')
    return config.parse({
      kind,
      rho: 7850,
      k: 50,
      cp: 480,
      hot: 100,
      initial: 20,
      dt: 0.05,
      steps: 1000,
    })
  if (kind === 'Cooling') return config.parse({ kind, initial: 90, cp: 480, steps: 1000, dt: 0.2 })
  if (kind === 'Exchanger') return config.parse({ kind, hot: 80 })
  return config.parse({ kind })
}
