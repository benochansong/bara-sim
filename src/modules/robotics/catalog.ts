import { z } from 'zod'
export const machines = [
  'Six-axis',
  'SCARA',
  'Cartesian',
  'Differential Drive',
  'AGV',
  'AMR',
  'Custom arm',
] as const
export const cell = [
  'Workpiece',
  'Obstacle',
  'Restricted area',
  'Safety gate',
  'Light curtain',
  'Charge dock',
  'Workbench',
  'Assembly station',
  'Weld station',
  'Inspection station',
  'Storage rack',
  'Pallet',
  'Safety fence',
  'Area sensor',
  'IK target',
] as const
export const robotKinds = [...machines, ...cell] as const
export const tools = [
  'Two finger',
  'Three finger',
  'Vacuum',
  'Magnetic',
  'Welding',
  'Painting',
  'Screwdriver',
  'Inspection',
  'Cutting',
  'Custom',
] as const
export const types = ['Revolute', 'Continuous', 'Prismatic', 'Fixed'] as const
const n = z.number().min(-10000).max(10000),
  pos = n.min(0.001),
  v = z.tuple([n, n, n]),
  zero = v.default([0, 0, 0]),
  str = z.string().max(64).default(''),
  flag = z.boolean().default(false)
export const joint = z
  .object({
    name: str,
    type: z.enum(types).default('Revolute'),
    axis: v.default([0, 1, 0]),
    offset: zero,
    twist: zero,
    link: v.default([1, 0, 0]),
    q: n.default(0),
    min: n.default(-170),
    max: n.default(170),
    speed: pos.default(100),
    acc: pos.default(300),
    torque: pos.default(200),
    mass: pos.default(2),
    damping: n.min(0).default(0.05),
    locked: flag,
  })
  .refine((j) => j.min <= j.q && j.q <= j.max && Math.hypot(...j.axis) > 0)
export const robot = z.object({
  joints: z.array(joint).max(24).default([]),
  mobile: flag,
  tcp: zero,
  tool: z.enum(tools).default('Two finger'),
  axes: flag,
  cloud: flag,
  closed: flag,
  trip: flag,
  target: v.default([1, 1, 0]),
  orientation: zero,
  pose: flag,
  frame: zero,
  rotation: zero,
  points: z
    .array(z.object({ name: z.string().max(48), q: z.array(n).max(24) }))
    .max(500)
    .default([]),
  program: z.string().max(12000).default('MOVEJ P1\nHOME'),
  speed: pos.default(1),
  acc: pos.default(2),
  capacity: pos.default(10),
  reach: pos.default(0.16),
  wheel: pos.default(0.1),
  track: pos.default(0.55),
  battery: n.min(0).max(100).default(100),
  wh: pos.default(250),
  priority: n.default(1),
  resource: str,
  start: str,
  stop: str,
  range: pos.default(5),
  fov: pos.max(360).default(100),
  period: pos.default(0.1),
  sensor: zero,
  noise: n.min(0).default(0),
})
export type Robot = z.infer<typeof robot>
export type J = Robot['joints'][number]
export function config(kind: string): Robot {
  const mobile = ['AGV', 'AMR', 'Differential Drive'].includes(kind)
  const y = [0, 1, 0],
    x = [1, 0, 0],
    z = [0, 0, 1],
    O = [0, 0, 0]
  const slide = (axis: number[]) => ({
    axis,
    link: O,
    type: 'Prismatic',
    min: -2,
    max: 2,
    speed: 1,
    acc: 3,
  })
  const parts =
    kind === 'Cartesian'
      ? [{ ...slide(x), offset: [0, 1.6, 0] }, slide(z), { ...slide(y), min: -1.5, max: 0.5 }]
      : kind === 'SCARA'
        ? [
            { axis: y, offset: [0, 1.4, 0], q: -40 },
            { axis: y, q: 80 },
            { ...slide(y), min: -1.25, max: 0, q: -0.35 },
            { axis: y, link: [0, -0.12, 0] },
          ]
        : kind === 'Custom arm'
          ? [{ axis: z }, { axis: z }]
          : kind === 'Six-axis'
            ? [
                { axis: y, link: [0, 0.55, 0] },
                { axis: z, q: 65 },
                { axis: z, q: -70 },
                { axis: x, link: [0.28, 0, 0] },
                { axis: z, q: -85, link: [0.24, 0, 0] },
                { axis: x, link: [0.16, 0, 0] },
              ]
            : []
  const joints = parts.map((a, i) => joint.parse({ ...a, name: 'J' + (i + 1) }))
  const q = joints.map((j) => j.q)
  if (q.length) q[0] = kind === 'Cartesian' ? 1 : 45
  return robot.parse({ mobile, joints, points: [{ name: 'P1', q: mobile ? [4, 0, 0] : q }] })
}
