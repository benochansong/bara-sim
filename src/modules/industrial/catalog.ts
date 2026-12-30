import { z } from 'zod'
export const conveyors = [
  'Belt Conveyor',
  'Roller Conveyor',
  'Chain Conveyor',
  'Screw Conveyor',
  'Inclined Conveyor',
  'Curved Conveyor',
] as const
export const machinery = [
  'Industrial Motor',
  'Compressor',
  'Industrial Pump',
  'Hydraulic Press',
  'Industrial Fan',
] as const
export const tanks = [
  'Water Tank',
  'Fuel Storage Tank',
  'Chemical Storage Tank',
  'Pressure Tank',
  'Mixing Tank',
  'Storage Tank',
  'Pressure Vessel',
] as const
export const storage = ['Silo', 'Hopper', 'Industrial Container'] as const
export const automation = [
  'Sorting Machine',
  'Robotic Arm',
  'Automatic Feeder',
  'Packaging Machine',
  'Palletizer',
] as const
export const layout = ['Factory Floor', 'Aisle', 'Work Zone'] as const
export const sensors = ['Proximity', 'Photoelectric', 'Weight', 'Metal Detection'] as const
export const products = [
  'Box',
  'Cylinder',
  'Metal Part',
  'Plastic Part',
  'Raw Material',
  'Finished Product',
] as const
export const equipment = [
  ...conveyors,
  ...machinery,
  ...tanks,
  ...storage,
  ...automation,
  ...layout,
] as const
const positive = z.number().min(0.01).max(10000),
  natural = z.number().min(0).max(1e6),
  on = z.boolean().default(true),
  off = z.boolean().default(false),
  ref = z.string().default('')
export const config = z.object({
  next: ref,
  branch: ref,
  motor: ref,
  source: ref,
  destination: ref,
  feed: off,
  enabled: on,
  reverse: off,
  length: positive.default(3),
  width: positive.default(1),
  height: positive.default(0.7),
  speed: natural.default(1),
  cycle: positive.default(1),
  power: natural.default(2),
  sensor: z.enum(sensors).default('Metal Detection'),
  threshold: natural.default(0.5),
  capacity: positive.default(1000),
  initial: natural.default(450),
  inlet: natural.default(20),
  outlet: natural.default(5),
  valve: on,
  discharge: on,
  pressure: natural.default(250),
  temperature: natural.default(20),
  flow: natural.default(50),
  rpm: natural.default(1450),
  fault: off,
  service: off,
  hours: natural.default(0),
  schedule: positive.default(500),
  failureAt: natural.default(0),
  cut: off,
})
export const factoryConfig = z.object({
  interval: positive.default(1.2),
  ideal: positive.default(1),
  type: z.enum(products).default('Box'),
  weight: positive.default(1),
  size: positive.max(4).default(0.35),
  mixed: off,
  defectEvery: z.int().nonnegative().default(0),
  emergency: off,
  metric: z.string().default('Production'),
  auto: on,
})
