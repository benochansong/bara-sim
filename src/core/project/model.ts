import { lab } from '../lab/model'
import { dynamics } from '../dynamics/model'
import { config as electrothermalConfig } from '../electrothermal/model'
import { config as thermalConfig } from '../thermal/model'
import { config as cfdConfig } from '../cfd/model'
import { config as femConfig } from '../fem/model'
import { notebook } from '../numerical/catalog'
import { component, system, roles } from '../multiphysics/schema'
import { air, airKinds, sky } from '../../modules/aviation/catalog'
import { power, powerKinds, grid } from '../../modules/energy/catalog'
import { transit, transportKinds, mobility } from '../../modules/transportation/catalog'
import { safety, safetyKinds, training } from '../../modules/safety/catalog'
import { building, buildingKinds, climate } from '../../modules/building/catalog'
import { robot, robotKinds } from '../../modules/robotics/catalog'
import { electricKinds, control, terminal } from '../../modules/electrical/catalog'
import { kinds as fluidKinds, fluidConfig, line } from '../../modules/fluid/catalog'
import { equipment, config, factoryConfig } from '../../modules/industrial/catalog'
import { drive, parts } from '../../modules/mechanical/catalog'
import { z } from 'zod'
export const id = () => crypto.randomUUID()
export const basic = ['Box', 'Sphere', 'Cylinder', 'Cone', 'Torus', 'Plane', 'Capsule'] as const
export const kinds = [
  ...basic,
  ...roles.filter((x) => x !== 'Cylinder'),
  ...parts,
  ...equipment,
  ...fluidKinds,
  ...electricKinds,
  ...robotKinds,
  ...buildingKinds,
  ...safetyKinds,
  ...airKinds,
  ...powerKinds,
  ...transportKinds,
] as const
export const n = z.number().min(-1e6).max(1e6),
  positive = n.min(0.001),
  unit = n.min(0).max(1)
export const vec = z.tuple([n, n, n])
export type V = z.infer<typeof vec>
export const bodies = ['Dynamic', 'Static', 'Kinematic position', 'Kinematic velocity'] as const
export const shapes = ['Auto', 'Box', 'Sphere', 'Capsule', 'Cylinder', 'Convex', 'Mesh'] as const
export const joints = ['Fixed', 'Revolute', 'Prismatic', 'Spherical', 'Rope', 'Spring'] as const
const yes = z.boolean().default(true),
  no = z.boolean().default(false),
  zero = vec.default([0, 0, 0]),
  nonnegative = n.min(0)
export const physics = z.object({
  enabled: yes,
  body: z.enum(bodies).default('Dynamic'),
  mass: positive.default(1),
  density: positive.default(1000),
  byDensity: no,
  velocity: zero,
  spin: zero,
  friction: nonnegative.default(0.5),
  bounce: unit.default(0.2),
  gravityScale: n.default(1),
  damping: nonnegative.default(0),
  angularDamping: nonnegative.default(0.05),
  collision: yes,
  shape: z.enum(shapes).default('Auto'),
  size: positive.default(1),
  group: z.int().min(1).max(65535).default(1),
  mask: z.int().min(0).max(65535).default(65535),
  force: zero,
  torque: zero,
  joint: z.enum(joints).default('Fixed'),
  target: z.string().default(''),
  axis: vec.default([0, 0, 1]),
  limit: no,
  low: n.default(-1),
  high: n.default(1),
  length: positive.default(1),
  stiffness: positive.default(50),
})
export const world = z.object({
  enabled: yes,
  gravity: vec.default([0, -9.81, 0]),
  gravityOn: yes,
  speed: positive.max(100).default(1),
  dt: positive.max(0.05).default(1 / 60),
  debug: z.array(z.string()).default([]),
})
export const objectSchema = z.object({
  id: z.uuid(),
  kind: z.enum(kinds),
  name: z.string().min(1).max(80),
  position: vec,
  rotation: vec.default([0, 0, 0]),
  scale: z.tuple([positive, positive, positive]).default([1, 1, 1]),
  color: z
    .string()
    .regex(/^#[a-f0-9]{6}$/i)
    .default('#59a9de'),
  roughness: unit.default(0.4),
  metalness: unit.default(0.3),
  opacity: unit.default(1),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  group: z.string().default(''),
  coupled: component.optional(),
  air: air.optional(),
  power: power.optional(),
  transit: transit.optional(),
  safety: safety.optional(),
  building: building.optional(),
  robot: robot.optional(),
  electric: terminal.optional(),
  line: line.optional(),
  equipment: config.prefault({}),
  drive: drive.prefault({}),
  physics: physics.prefault({}),
})
export type Item = z.infer<typeof objectSchema>
export const view = z.object({
  eye: vec.default([6, 5, 8]),
  target: vec.default([0, 1, 0]),
  ortho: z.boolean().default(false),
  grid: z.boolean().default(true),
  axis: z.boolean().default(true),
  snap: z.boolean().default(false),
  zoom: positive.default(1),
})
export function make(kind: Item['kind'], position: V = [0, 1, 0], options: Partial<Item> = {}) {
  return objectSchema.parse({
    id: id(),
    kind,
    name: kind,
    position,
    equipment: { feed: kind === 'Automatic Feeder' },
    drive: { diameter: kind === 'Shaft' ? 0.25 : 1 },
    physics: {
      body: kind === 'Plane' ? 'Static' : 'Dynamic',
      enabled: (basic as readonly string[]).includes(kind),
    },
    ...options,
  })
}
export const schema = z
  .object({
    version: z.literal(1),
    id: z.uuid(),
    name: z.string().trim().min(1).max(80),
    date: z.number(),
    control: control.prefault({}),
    sky: sky.prefault({}),
    thermal: thermalConfig.prefault({}),
    electrothermal: electrothermalConfig.prefault({}),
    dynamics: dynamics.prefault({}),
    lab: lab.prefault({}),
    cfd: cfdConfig.prefault({}),
    fem: femConfig.prefault({}),
    numerical: notebook.prefault({}),
    system: system.prefault({}),
    grid: grid.prefault({}),
    mobility: mobility.prefault({}),
    training: training.prefault({}),
    climate: climate.prefault({}),
    fluid: fluidConfig.prefault({}),
    factory: factoryConfig.prefault({}),
    world: world.prefault({}),
    view: view.prefault({}),
    objects: z
      .array(objectSchema)
      .max(5000)
      .refine((a) => new Set(a.map((o) => o.id)).size === a.length),
  })
  .refine((p) => {
    const ids = new Set(p.objects.filter((o) => o.electric).map((o) => o.id))
    return (
      p.control.wires.every((w) =>
        [w.a, w.b].every((k) => ids.has(k.slice(0, -2)) && /:[01]$/.test(k)),
      ) &&
      p.objects.every((o) => !(o.line && o.electric)) &&
      Object.keys(p.control.inputs).every((k) => /^(I\d{1,3}\.[0-7]|AI\d{1,3})$/.test(k))
    )
  }, 'Invalid component or PLC input')
export type Project = z.infer<typeof schema>
export const blank = (name = 'Untitled') =>
  schema.parse({ version: 1, id: id(), name, date: Date.now(), objects: [] })
