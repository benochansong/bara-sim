import { z } from 'zod'
export const stage = z.object({
  mass: z.number().min(0.01).max(1e7),
  stiffness: z.number().min(0.01).max(1e10),
})
export const dynamics = z
  .object({
    version: z.literal(1).default(1),
    signal: z
      .object({
        window: z.enum(['Rectangular', 'Hann', 'Hamming', 'Blackman']).default('Hann'),
        center: z.boolean().default(true),
        external: z.boolean().default(false),
        record: z
          .object({
            start: z.number().min(-1e8).max(1e8),
            rate: z.number().min(0.01).max(1e6),
            samples: z.array(z.number().min(-1e10).max(1e10)).min(16).max(16385),
          })
          .optional(),
      })
      .prefault({}),
    harmonic: z
      .object({
        start: z.number().min(0).max(1000).default(0),
        end: z.number().min(0.01).max(1000).default(24),
        points: z.union([z.literal(121), z.literal(481), z.literal(1921)]).default(481),
        base: z.boolean().default(false),
        amplitude: z.number().positive().max(1e6).default(100),
        travel: z.number().positive().max(1000).default(1),
      })
      .prefault({}),
    stages: z
      .array(stage)
      .min(1)
      .max(6)
      .default([
        { mass: 120, stiffness: 240000 },
        { mass: 75, stiffness: 135000 },
      ]),
    source: z.int().min(0).max(5).default(1),
    sensor: z.int().min(0).max(5).default(1),
    damping: z.number().min(0).max(1).default(0.025),
    drive: z.enum(['release', 'pulse', 'sine']).default('pulse'),
    force: z.number().min(-1e8).max(1e8).default(160),
    offset: z.number().min(-1000).max(1000).default(2),
    frequency: z.number().min(0.01).max(1000).default(5),
    pulse: z.number().min(0.001).max(8).default(0.06),
    rate: z
      .union([z.literal(128), z.literal(256), z.literal(512), z.literal(1024), z.literal(2048)])
      .default(512),
    duration: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]).default(2),
  })
  .refine((c) => Math.max(c.sensor, c.source) < c.stages.length)
export type Model = z.infer<typeof dynamics>
export function example(n: number) {
  if (n === 1)
    return dynamics.parse({
      stages: [{ mass: 10, stiffness: 10000 }],
      sensor: 0,
      source: 0,
      drive: 'release',
    })
  if (n === 3)
    return dynamics.parse({
      stages: [
        { mass: 3000, stiffness: 2e6 },
        { mass: 2500, stiffness: 1.6e6 },
        { mass: 1800, stiffness: 1e6 },
      ],
      source: 2,
      sensor: 2,
      drive: 'sine',
      force: 1200,
      frequency: 2,
    })
  return dynamics.parse({})
}
