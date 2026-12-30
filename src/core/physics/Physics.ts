import R from '@dimforge/rapier3d-compat'
import { Vector3 as Vec, Quaternion, Euler, MathUtils } from 'three'
import type { Item, Project, V } from '../project/model'
import { geometry } from '../rendering/geometry'
export const ready = R.init()
const vec = (v: V) => new Vec(...v)
const quat = (o: Item) =>
  new Quaternion().setFromEuler(new Euler(...(o.rotation.map(MathUtils.degToRad) as V)))
function collider(o: Item) {
  const p = o.physics,
    C = R.ColliderDesc,
    [x, y, z] = o.scale.map((v) => (v * p.size) / 2)
  const type = p.shape === 'Auto' ? o.kind : p.shape
  switch (type) {
    case 'Sphere':
      return C.ball(Math.max(x, y, z))
    case 'Cylinder':
      return C.cylinder(y, Math.max(x, z))
    case 'Cone':
      return C.cone(y, Math.max(x, z))
    case 'Plane':
      return C.cuboid(2 * x, 0.01, 2 * z)
    case 'Capsule':
      return C.capsule(y * 0.7, Math.max(x, z) * 0.7)
    case 'Torus':
    case 'Convex':
    case 'Mesh': {
      const g = geometry(o)
      g.scale(x * 2, y * 2, z * 2)
      const vertices = new Float32Array(g.attributes.position.array),
        indices = new Uint32Array(
          g.index?.array ?? Array.from({ length: vertices.length / 3 }, (_, i) => i),
        )
      g.dispose()
      return type === 'Convex'
        ? (C.convexHull(vertices) ?? C.cuboid(x, y, z))
        : C.trimesh(vertices, indices)
    }
    default:
      return C.cuboid(x, y, z)
  }
}
export type Sample = Record<string, number>
export class Physics {
  world = new R.World({ x: 0, y: -9.81, z: 0 })
  events = new R.EventQueue(true)
  bodies = new Map<string, R.RigidBody>()
  config = new Map<string, Item>()
  collisions = 0
  time = 0
  ms = 0
  impact = 0
  impactSpeed = 0
  previous = new Map<string, Vec>()
  contacts: Vec[] = []
  constructor(project: Project) {
    this.world.createCollider(
      R.ColliderDesc.cuboid(100, 0.05, 100).setTranslation(0, -0.05, 0).setFriction(0.6),
    )
    this.configure(project)
  }
  configure(project: Project) {
    const w = project.world,
      g = w.gravityOn ? vec(w.gravity) : new Vec()
    if (!g.equals(this.world.gravity)) {
      this.world.gravity = g
      this.bodies.forEach((b) => b.wakeUp())
    }
    this.world.timestep = w.dt
    const items = project.objects.filter((o) => o.physics.enabled)
    const next = new Map(items.map((o) => [o.id, o]))
    let rebuild = false
    for (const [id, b] of this.bodies)
      if (!next.has(id)) {
        this.world.removeRigidBody(b)
        this.bodies.delete(id)
        rebuild = true
      }
    for (const o of items) {
      const p = o.physics,
        old = this.config.get(o.id),
        a = old?.physics
      if (old === o) continue
      let b = this.bodies.get(o.id)
      if (
        !b ||
        p.body !== a?.body ||
        p.shape !== a.shape ||
        p.size !== a.size ||
        o.scale !== old?.scale
      ) {
        const pos = b?.translation(),
          rot = b?.rotation(),
          v = b?.linvel(),
          spin = b?.angvel()
        if (b) this.world.removeRigidBody(b)
        const D = R.RigidBodyDesc
        b = this.world.createRigidBody(
          p.body === 'Static'
            ? D.fixed()
            : p.body === 'Dynamic'
              ? D.dynamic()
              : p.body === 'Kinematic position'
                ? D.kinematicPositionBased()
                : D.kinematicVelocityBased(),
        )
        this.bodies.set(o.id, b)
        this.world.createCollider(collider(o).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), b)
        b.setTranslation(pos ?? vec(o.position), true)
        b.setRotation(rot ?? quat(o), true)
        b.setLinvel(v ?? vec(p.velocity), true)
        b.setAngvel(spin ?? vec(p.spin), true)
        rebuild = true
      }
      if (o.position !== old?.position) b.setTranslation(vec(o.position), true)
      if (o.rotation !== old?.rotation) b.setRotation(quat(o), true)
      if (a?.velocity !== p.velocity) b.setLinvel(vec(p.velocity), true)
      if (a?.spin !== p.spin) b.setAngvel(vec(p.spin), true)
      b.setLinearDamping(p.damping)
      b.setAngularDamping(p.angularDamping)
      b.setGravityScale(p.gravityScale, true)
      const c = b.collider(0)
      c.setFriction(p.friction)
      c.setRestitution(p.bounce)
      c.setCollisionGroups(p.collision ? ((p.group << 16) | p.mask) >>> 0 : 0)
      if (p.byDensity) c.setDensity(p.density)
      else c.setMass(p.mass)
      b.recomputeMassPropertiesFromColliders()
      b.wakeUp()
      if (a !== p || old?.position !== o.position) rebuild = true
    }
    this.config = next
    if (rebuild) this.connect()
  }
  connect() {
    const all: R.ImpulseJoint[] = []
    this.world.impulseJoints.forEach((j) => all.push(j))
    all.forEach((j) => this.world.removeImpulseJoint(j, true))
    for (const [id, o] of this.config) {
      const p = o.physics,
        a = this.bodies.get(id)!,
        b = this.bodies.get(p.target)
      if (!b || a === b) continue
      const J = R.JointData,
        origin = new Vec(),
        axis = vec(p.axis)
      if (!axis.length()) axis.z = 1
      axis.normalize()
      const offset = new Vec()
        .copy(a.translation())
        .sub(b.translation())
        .applyQuaternion(new Quaternion().copy(b.rotation()).invert())
      const frame = new Quaternion()
        .copy(b.rotation())
        .invert()
        .multiply(new Quaternion().copy(a.rotation()))
      const desc =
        p.joint === 'Spring'
          ? J.spring(p.length, p.stiffness, 2, origin, origin)
          : p.joint === 'Rope'
            ? J.rope(p.length, origin, origin)
            : p.joint === 'Spherical'
              ? J.spherical(origin, offset)
              : p.joint === 'Revolute'
                ? J.revolute(origin, offset, axis)
                : p.joint === 'Prismatic'
                  ? J.prismatic(origin, offset, axis)
                  : J.fixed(origin, new Quaternion(), offset, frame)
      const joint = this.world.createImpulseJoint(desc, a, b, true)
      joint.setContactsEnabled(false)
      if (
        p.limit &&
        (joint instanceof R.RevoluteImpulseJoint || joint instanceof R.PrismaticImpulseJoint)
      )
        joint.setLimits(Math.min(p.low, p.high), Math.max(p.low, p.high))
    }
  }
  apply(id: string, mode: string) {
    const b = this.bodies.get(id),
      p = this.config.get(id)?.physics
    if (!b || !p) return
    if (mode === 'Force') b.addForce(vec(p.force), true)
    if (mode === 'Impulse') b.applyImpulse(vec(p.force), true)
    if (mode === 'Torque') b.addTorque(vec(p.torque), true)
    if (mode === 'Torque impulse') b.applyTorqueImpulse(vec(p.torque), true)
    if (mode === 'Clear') {
      b.resetForces(true)
      b.resetTorques(true)
    }
  }
  step(dt: number, showContacts = false) {
    const start = performance.now()
    this.world.timestep = dt
    this.bodies.forEach((b, id) => {
      const p = this.config.get(id)!.physics
      this.previous.set(id, new Vec().copy(b.linvel()))
      if (p.body === 'Kinematic position') {
        b.setNextKinematicTranslation(
          new Vec().copy(b.translation()).addScaledVector(vec(p.velocity), dt),
        )
        const spin = vec(p.spin),
          angle = spin.length() * dt
        if (angle)
          b.setNextKinematicRotation(
            new Quaternion()
              .setFromAxisAngle(spin.normalize(), angle)
              .multiply(new Quaternion().copy(b.rotation())),
          )
      }
    })
    this.world.step(this.events)
    this.time += dt
    this.contacts = []
    this.events.drainCollisionEvents((x, y, start) => {
      if (start) {
        this.collisions++
        if (!this.impact) {
          this.impact = this.time
          this.bodies.forEach((b, id) => {
            if ([x, y].includes(b.collider(0).handle))
              this.impactSpeed = Math.max(this.impactSpeed, this.previous.get(id)?.length() ?? 0)
          })
        }
      }
    })
    if (showContacts)
      this.bodies.forEach((b) =>
        this.world.contactPairsWith(b.collider(0), (c) =>
          this.world.contactPair(b.collider(0), c, (m) => {
            for (let i = 0; i < m.numSolverContacts(); i++)
              this.contacts.push(new Vec().copy(m.solverContactPoint(i)!))
          }),
        ),
      )
    this.ms = performance.now() - start
  }
  sample(id: string): Sample {
    const b = this.bodies.get(id),
      p = this.config.get(id)?.physics
    let sleeping = 0
    this.bodies.forEach((b) => {
      if (b.isSleeping()) sleeping++
    })
    const out: Sample = {
      Bodies: this.bodies.size,
      Awake: this.bodies.size - sleeping,
      Sleeping: sleeping,
      Collisions: this.collisions,
      'Physics ms': this.ms,
    }
    if (this.impact) Object.assign(out, { 'First hit s': this.impact, 'Pre-hit m/s': this.impactSpeed })
    if (!b || !p) return out
    const v = new Vec().copy(b.linvel()),
      pos = new Vec().copy(b.translation()),
      m = b.mass(),
      acc =
        v
          .clone()
          .sub(this.previous.get(id) ?? v)
          .length() / this.world.timestep
    return {
      ...out,
      'Speed m/s': v.length(),
      'Y m': pos.y,
      'X m': pos.x,
      'Acceleration m/s²': acc,
      'Angular rad/s': new Vec().copy(b.angvel()).length(),
      'Kinetic J': 0.5 * m * v.lengthSq(),
      'Potential J': -m * pos.dot(this.world.gravity) * p.gravityScale,
      'Momentum X kg m/s': m * v.x,
      'Mass kg': m,
    }
  }
  free() {
    this.events.free()
    this.world.free()
  }
}
