import { z } from 'zod'
export const gears = [
  'Spur Gear',
  'Helical Gear',
  'Bevel Gear',
  'Worm Gear',
  'Rack and Pinion',
  'Internal Gear',
] as const
export const bearings = [
  'Ball Bearing',
  'Angular Bearing',
  'Roller Bearing',
  'Tapered Bearing',
  'Thrust Bearing',
] as const
export const motors = [
  'AC Motor',
  'DC Motor',
  'Induction Motor',
  'Servo Motor',
  'Stepper Motor',
] as const
export const links = [
  'Disc Cam',
  'Eccentric Cam',
  'Connecting Rod',
  'Crankshaft',
  'Slider Crank',
  'Four Bar',
] as const
export const parts = [...gears, 'Shaft', ...bearings, 'Pulley', 'Belt', ...motors, ...links] as const
export const includes = (list: readonly string[], k: string) => list.includes(k)
const pos = z.number().min(0.001).max(10000),
  nat = z.number().nonnegative().max(1e6)
export const drive = z.object({
  driver: z.string().default(''),
  teeth: z.int().min(6).max(180).default(20),
  module: pos.max(1).default(0.06),
  pressure: pos.max(45).default(20),
  diameter: pos.default(1),
  length: pos.default(2),
  rpm: nat.default(30),
  reverse: z.boolean().default(false),
  running: z.boolean().default(true),
  accel: pos.default(120),
  decel: pos.default(150),
  load: nat.default(100),
  torque: nat.default(10),
  watts: pos.default(1500),
  voltage: pos.default(220),
  amps: pos.default(8),
  rated: pos.default(1450),
  tension: nat.default(100),
  cross: z.boolean().default(false),
  cut: z.boolean().default(false),
  explode: z.boolean().default(false),
  path: z.boolean().default(false),
  material: z.string().default('Steel'),
})
