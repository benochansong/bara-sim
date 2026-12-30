import { z } from 'zod'
export const pipes = ['Straight Pipe', 'Flexible Pipe', 'Hydraulic Hose', 'Pneumatic Hose'] as const
export const fittings = [
  'Elbow 45°',
  'Elbow 90°',
  'Tee Joint',
  'Cross Joint',
  'Reducer',
  'Expander',
  'Flange',
  'Pipe Cap',
  'Pipe Connector',
  'Flow Restriction',
] as const
export const valves = [
  'Ball Valve',
  'Gate Valve',
  'Globe Valve',
  'Butterfly Valve',
  'Check Valve',
  'Relief Valve',
  'Control Valve',
  'Pressure Reducing Valve',
  'Directional Control Valve',
  'Pressure Relief Valve',
  'Solenoid Valve',
  'Pressure Regulator',
] as const
export const pumps = [
  'Centrifugal Pump',
  'Positive Displacement Pump',
  'Gear Pump',
  'Piston Pump',
  'Diaphragm Pump',
  'Submersible Pump',
  'Hydraulic Pump',
  'Industrial Pump',
] as const
export const tanks = [
  'Water Tank',
  'Pressure Tank',
  'Reservoir',
  'Open Water Tank',
  'Closed Tank',
  'Elevated Tank',
  'Underground Tank',
  'Hydraulic Reservoir',
  'Pressure Vessel',
  'Air Receiver',
] as const
export const devices = [
  'Compressor',
  'Air Compressor',
  'Heat Exchanger',
  'Filter',
  'Flow Meter',
  'Pressure Gauge',
  'Hydraulic Cylinder',
  'Hydraulic Motor',
  'Hydraulic Filter',
  'Pneumatic Cylinder',
  'Air Filter',
] as const
export const boundaries = ['Source', 'Junction', 'Outlet', 'Pressure Boundary', 'Flow Source'] as const
export const kinds = [
  ...boundaries,
  ...pipes,
  ...fittings,
  ...valves,
  ...pumps,
  ...tanks,
  ...devices,
] as const
export type Kind = (typeof kinds)[number]
export const has = (list: readonly string[], x: string) => list.includes(x)
export const paths = ['Straight', 'Curved', 'Orthogonal', 'Multi-point', 'Vertical'] as const
export const materials = [
  'Carbon Steel',
  'Stainless Steel',
  'Copper',
  'PVC',
  'HDPE',
  'Cast Iron',
  'Rubber',
] as const
// Roughness (mm), illustrative pressure (kPa) and temperature (°C), never certification data.
export const defaults = [
  [0.045, 1600, 200],
  [0.015, 2000, 250],
  [0.0015, 1000, 100],
  [0.0015, 600, 50],
  [0.007, 600, 55],
  [0.26, 1000, 120],
  [0.05, 400, 70],
]
export const media = [
  'Water',
  'Air',
  'Hydraulic Oil',
  'Lubricating Oil',
  'Steam',
  'Custom Fluid',
] as const
export const modes = [
  'Particles',
  'Arrows',
  'Streamline',
  'Velocity',
  'Pressure',
  'Temperature',
  'Transparent',
  'Cutaway',
] as const
export const sensors = [
  'Pressure',
  'Flow',
  'Temperature',
  'Level',
  'Differential pressure',
  'Velocity',
] as const
export const faults = [
  'Normal',
  'Leak',
  'Blockage',
  'Pump failure',
  'Valve failure',
  'Low level',
  'Overflow',
  'Abnormal pressure',
  'Reverse flow',
  'Filter blockage',
  'Cavitation warning',
] as const
const pos = z.number().positive().max(1e10),
  nat = z.number().min(0).max(1e10),
  signed = z.number().min(-1e9).max(1e9),
  ref = z.string().default('')
export const fluidConfig = z.object({
  version: z.literal(1).default(1),
  medium: z.enum(media).default('Water'),
  rho: pos.default(1000),
  mu: pos.default(0.001),
  temp: z.number().min(-273).max(2000).default(20),
  ambient: pos.default(101325),
  compressibility: nat.default(4.6e-10),
  cp: pos.default(4180),
  conductivity: pos.default(0.6),
  mode: z.enum(modes).default('Particles'),
  metric: z.string().default('Flow L/s'),
  lab: z.number().int().default(-1),
  snap: z.boolean().default(true),
})
export type Fluid = z.infer<typeof fluidConfig>
export function properties(i: number) {
  const [rho, mu, cp, conductivity, compressibility, temp] = [
    [1000, 0.001, 4180, 0.6, 4.6e-10, 20],
    [1.204, 0.0000181, 1005, 0.026, 1 / 101325, 20],
    [870, 0.04, 1900, 0.13, 7e-10, 40],
    [890, 0.12, 2000, 0.14, 7e-10, 40],
    [0.6, 0.000012, 2010, 0.025, 1e-5, 100],
    [1000, 0.001, 4180, 0.6, 0, 20],
  ][i]
  return { medium: media[i], rho, mu, cp, conductivity, compressibility, temp }
}
export const sensor = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(48),
  type: z.enum(sensors),
  alternate: z.boolean().default(false),
  threshold: signed.default(1000),
  error: nat.max(100).default(0),
})
export const line = z.object({
  from: ref,
  to: ref,
  path: z.enum(paths).default('Straight'),
  points: z
    .array(z.tuple([signed, signed, signed]))
    .max(32)
    .default([]),
  diameter: pos.min(0.001).max(10).default(0.1),
  outDiameter: pos.min(0.001).max(10).default(0.1),
  wall: pos.default(0.005),
  material: z.enum(materials).default('Carbon Steel'),
  roughness: nat.default(0.045),
  maxPressure: pos.default(1600),
  maxTemp: signed.default(200),
  length: pos.default(2),
  k: nat.default(0),
  pressure: signed.default(0),
  flow: nat.default(10),
  opening: nat.max(100).default(100),
  automatic: z.boolean().default(false),
  setpoint: nat.default(100),
  direction: z.enum(['Extend', 'Retract', 'Hold']).default('Extend'),
  rated: pos.default(1450),
  head: pos.default(25),
  ratedFlow: pos.default(20),
  efficiency: pos.max(1).default(0.78),
  bore: pos.default(0.1),
  rod: nat.default(0.04),
  stroke: pos.default(1),
  load: nat.default(100),
  displacement: pos.default(100),
  payload: ref,
  radius: pos.default(0.5),
  height: pos.default(2),
  shape: z.enum(['Cylinder', 'Box']).default('Cylinder'),
  low: nat.max(100).default(15),
  high: nat.max(100).default(90),
  fault: z.enum(faults).default('Normal'),
  sensors: z.array(sensor).max(32).default([]),
})
export type Line = z.infer<typeof line>
export type Sensor = z.infer<typeof sensor>
