import { z } from 'zod'
import { parameters } from './resample'
export const instrument = z
  .object({
    file: z.string().max(255),
    time: z.string().min(1).max(128),
    axis: z.string().min(1).max(128),
    clock: z.enum(['s', 'ms', 'µs']),
    unit: z.enum(['m/s²', 'g', 'mg', 'mm/s²']),
    zero: z.number().min(-1e8).max(1e8),
    scale: z
      .number()
      .min(-1e6)
      .max(1e6)
      .refine((x) => x !== 0),
  })
  .refine((s) => s.time !== s.axis)
export const stage = z.object({
  mass: z.number().min(0.01).max(1e7),
  stiffness: z.number().min(0.01).max(1e10),
})
export const experiment = z
  .object({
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
export const dynamics = z
  .object({
    version: z.literal(1).default(1),
    replay: z
      .object({
        speed: z.number().min(0.001).max(2).default(0.25),
        gain: z.number().min(0.01).max(2).default(1),
        loop: z.boolean().default(true),
        ghost: z.boolean().default(true),
      })
      .prefault({}),
    calibration: z
      .object({
        lo: z.number().min(0.1).max(5).default(0.6),
        hi: z.number().min(0.1).max(5).default(1.4),
        z0: z.number().min(0).max(0.99).default(0),
        z1: z.number().min(0).max(0.99).default(0.1),
        percent: z.number().min(40).max(85).default(65),
      })
      .prefault({}),
    decay: z
      .object({
        start: z.number().min(0).max(2e6).default(0),
        end: z.number().min(0).max(2e6).default(0),
        floor: z.number().min(0.01).max(90).default(5),
      })
      .prefault({}),
    validation: z
      .object({
        baseline: experiment.optional(),
        useCsv: z.boolean().default(false),
        lag: z.number().min(-1000000).max(1000000).default(0),
        goal: z.number().min(0).max(1e9).default(0.1),
      })
      .prefault({}),
    design: z
      .object({
        m0: z.number().min(0.1).max(5).default(0.8),
        m1: z.number().min(0.1).max(5).default(1.2),
        k0: z.number().min(0.1).max(5).default(0.7),
        k1: z.number().min(0.1).max(5).default(1.3),
        tolerance: z.number().min(0).max(50).default(5),
        limit: z.number().min(0.001).max(1e8).default(100),
        steps: z.union([z.literal(3), z.literal(5), z.literal(9)]).default(5),
      })
      .prefault({}),
    fatigue: z
      .object({
        area: z.number().min(0.001).max(1e7).default(10),
        preload: z.number().min(-1e4).max(1e4).default(0),
        kt: z.number().min(1).max(20).default(1),
        reference: z.number().min(0.01).max(1e4).default(120),
        cycles: z.number().min(1).max(1e12).default(1e6),
        slope: z.number().min(1).max(20).default(4),
        blocks: z.number().min(1).max(1e12).default(10000),
        ultimate: z.number().min(1).max(1e5).default(450),
        goodman: z.boolean().default(true),
      })
      .prefault({}),
    signal: z
      .object({
        window: z.enum(['Rectangular', 'Hann', 'Hamming', 'Blackman']).default('Hann'),
        center: z.boolean().default(true),
        external: z.boolean().default(false),
        processing: z.object({ rate: z.number(), cutoff: z.number() }).optional(),
        record: z
          .object({
            instrument: instrument.optional(),
            start: z.number().min(-1e8).max(1e8),
            rate: z.number().min(0.01).max(1e6),
            samples: z.array(z.number().min(-1e10).max(1e10)).min(16).max(16385),
          })
          .optional(),
      })
      .refine((s) => !s.processing || (!!s.record && parameters(s.record, s.processing).valid))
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
    ...experiment.shape,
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
