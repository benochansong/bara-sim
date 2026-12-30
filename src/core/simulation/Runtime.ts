import { Session } from '../multiphysics/session'
import { paint } from '../multiphysics/models'
import { schema } from '../project/model'
import { AviationEngine } from '../../modules/aviation/engine'
import { EnergyEngine } from '../../modules/energy/engine'
import { TransportEngine } from '../../modules/transportation/engine'
import { SafetyEngine } from '../../modules/safety/engine'
import { BuildingEngine } from '../../modules/building/engine'
import { RobotEngine } from '../../modules/robotics/engine'
import { Automation } from '../../modules/electrical/automation'
import { displayElectrical } from '../../modules/electrical/view'
import { FluidEngine } from '../../modules/fluid/engine'
import { renderFluid } from '../../modules/fluid/view'
import { Factory } from '../../modules/industrial/Factory'
import { FactoryView } from '../../modules/industrial/FactoryView'
import { Motion } from '../../modules/mechanical/Motion'
import * as T from 'three'
import { create } from 'zustand'
import { get, set } from '../../stores/editor'
import { Physics, ready, type Sample } from '../physics/Physics'
import { dispose } from '../rendering/geometry'
export const live = create<{ data: Sample[]; loaded: boolean }>(() => ({ data: [], loaded: false }))
let loaded = false
ready.then(() => {
  loaded = true
  live.setState({ loaded })
})
export let active: Runtime | undefined
export class Runtime {
  unified?: Session
  failure = ''
  stopped?: Session
  aviation = new AviationEngine()
  energy = new EnergyEngine()
  transport = new TransportEngine()
  safety = new SafetyEngine()
  building = new BuildingEngine()
  robot = new RobotEngine()
  electrical = new Automation()
  fluid = new FluidEngine()
  factory = new Factory()
  factoryView: FactoryView
  motion = new Motion()
  physics?: Physics
  tracked = ''
  clock = 0
  acc = 0
  last = performance.now()
  sampleTime = -1
  debugTime = -1
  overlay = new T.Group()
  nodes: Map<string, T.Object3D>
  project = get().project
  constructor(scene: T.Scene, nodes: Map<string, T.Object3D>) {
    this.factoryView = new FactoryView(scene)
    this.nodes = nodes
    scene.add(this.overlay)
    active = this
  }
  reset() {
    if (this.unified) {
      this.unified.change('Stopped')
      this.stopped = this.unified
    }
    this.unified = undefined
    this.failure = ''
    this.aviation = new AviationEngine()
    this.energy = new EnergyEngine()
    this.transport = new TransportEngine()
    this.safety = new SafetyEngine()
    this.building.restore(this.project.objects, this.nodes)
    this.building = new BuildingEngine()
    this.robot.restore(this.project.objects, this.nodes)
    this.robot = new RobotEngine()
    this.electrical = new Automation()
    this.fluid = new FluidEngine()
    this.factory = new Factory()
    this.factoryView.clear()
    this.motion.reset()
    this.physics?.free()
    this.physics = undefined
    this.clock = this.acc = 0
    this.sampleTime = this.debugTime = -1
    this.clear()
    live.setState({ data: [] })
  }
  destroy() {
    this.reset()
    this.stopped = undefined
    this.factoryView.destroy()
    this.overlay.removeFromParent()
    if (active === this) active = undefined
  }
  clear() {
    for (const n of [...this.overlay.children]) dispose(n)
  }
  ensure() {
    if (!loaded) return
    const p = get().project
    if (!this.physics) this.physics = new Physics(p)
    else if (this.project !== p) this.physics.configure(p)
    this.project = p
    return this.physics
  }
  single() {
    set({ run: 'paused' })
    this.tick(true)
  }
  tick(single = false) {
    const now = performance.now(),
      elapsed = Math.min(0.2, (now - this.last) / 1000)
    this.last = now
    const { project, run, selection } = get(),
      w = project.world,
      id = selection.at(-1) ?? project.objects[0]?.id
    if (id !== this.tracked) {
      this.tracked = id
      live.setState({ data: [] })
      this.sampleTime = -1
    }
    if (run === 'ready') {
      if (this.physics) this.reset()
      displayElectrical(project.objects, this.nodes, this.electrical, true)
      renderFluid(this.fluid, this.nodes, project.objects, project.fluid, 0, true)
      return
    }
    const enabled =
      project.system.enabled &&
      (project.objects.some((o) => o.coupled) ||
        project.system.links.some((l) => project.objects.some((o) => o.id === l.from)) ||
        get().page === 'multiphysics')
    if (this.failure) {
      if (run === 'running') set({ run: 'paused' })
      return
    }
    let ph: Physics | undefined
    try {
      if (enabled && !this.unified && loaded) {
        schema.parse(project)
        this.unified = new Session(project, this)
      }
      ph = this.ensure()
    } catch (err) {
      this.failure = String(err)
      set({ run: 'paused' })
      live.setState({ data: [] })
      return
    }
    if (!ph) return
    const u = this.unified
    if (u) {
      if (u.failed || u.status === 'Completed') {
        if (run === 'running') set({ run: 'paused' })
        return
      }
      if (u.p.objects !== project.objects || u.p.system !== project.system) {
        this.failure = 'Design changed · Stop and Run'
        set({ run: 'paused' })
        live.setState({ data: [...live.getState().data] })
        return
      }
      if (run === 'running') {
        u.replay = -1
        u.wall += elapsed
      }
      u.change(run === 'running' ? 'Running' : 'Paused')
    }
    if (run === 'running') this.acc = Math.min(this.acc + elapsed * w.speed, w.dt * 100)
    if (single) this.acc = w.dt
    let count = 0
    while ((single || run === 'running') && this.acc >= w.dt && count++ < 100) {
      if (u) {
        const dt = project.system.variable && !single ? Math.min(0.05, this.acc) : w.dt
        const ok = u.advance(dt)
        if (ok) {
          this.clock += dt
          this.acc = Math.max(0, this.acc - dt)
        }
        if (!ok || u.status === 'Completed') {
          set({ run: 'paused', ...(u.faultId ? { selection: [u.faultId] } : {}) })
          live.setState({ data: [...live.getState().data] })
          break
        }
        continue
      }
      this.safety.step(project, w.dt, this)
      const freeze = this.safety.latched
      const design = this.electrical.run(
        freeze ? { ...project, control: { ...project.control, emergency: true } } : project,
        w.dt,
        this,
      )
      if (!freeze) {
        if (w.enabled && !project.factory.emergency) ph.step(w.dt, w.debug.includes('Contacts'))
        if (!project.factory.emergency) this.motion.step(design.objects, w.dt)
        this.factory.step(design, w.dt, this.motion)
        this.fluid.step(design, w.dt, this.motion, ph)
        this.robot.step(design, w.dt, this)
        this.building.step(design, w.dt, this)
        this.transport.step(design, w.dt, this)
        this.aviation.step(design, w.dt, this)
        this.energy.step(design, w.dt, this)
      }
      this.clock += w.dt
      this.acc -= w.dt
    }
    displayElectrical(project.objects, this.nodes, this.electrical, false)
    if (
      !u &&
      !this.electrical.last &&
      run === 'paused' &&
      (this.fluid.last !== project.objects || this.fluid.config !== project.fluid)
    ) {
      this.fluid.step(project, 0, this.motion)
      this.sampleTime = -1
    }
    renderFluid(this.fluid, this.nodes, project.objects, project.fluid, this.clock, false)
    this.motion.render(project.objects, this.nodes)
    this.factoryView.render(this.factory, this.nodes)
    this.robot.render(project.objects, this.nodes)
    this.building.render(project, this.nodes)
    this.safety.render(project, this.nodes)
    this.transport.render(project, this.nodes)
    this.aviation.render(project, this.nodes)
    this.energy.render(project, this.nodes)
    if (w.enabled)
      ph.bodies.forEach((b, k) => {
        const n = this.nodes.get(k)
        if (n) {
          n.position.copy(b.translation())
          n.quaternion.copy(b.rotation())
        }
      })
    if (u) paint(u, this.nodes)
    if (this.clock - this.sampleTime >= 0.08 || single || this.sampleTime < 0) {
      this.sampleTime = this.clock
      const o = project.objects.find((x) => x.id === id)
      const sample: Sample = { Time: this.clock, ...(w.enabled && ph.bodies.size ? ph.sample(id) : {}) }
      if (o) Object.assign(sample, this.motion.sample(o))
      Object.assign(
        sample,
        this.factory.sample(project, id),
        this.fluid.sample(id),
        this.robot.sample(id),
        this.transport.sample(id),
        this.aviation.sample(id),
        this.energy.sample(id),
        this.safety.sample(project),
        this.building.sample(id),
        this.electrical.sample(id),
      )
      if (u) {
        u.sample()
        Object.assign(sample, u.metrics)
      }
      if (this.fluid.error) {
        live.setState({ data: [] })
        return
      }
      live.setState((s) => ({ data: [...s.data.slice(-1199), sample] }))
    }
    if (w.debug.length && now - this.debugTime > 75) {
      this.debugTime = now
      this.draw(ph, w.debug)
    } else if (!w.debug.length && this.overlay.children.length) this.clear()
  }
  draw(ph: Physics, flags: string[]) {
    this.clear()
    const lines = (a: Float32Array | number[], color: number) => {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(a, 3))
      this.overlay.add(
        new T.LineSegments(geo, new T.LineBasicMaterial({ color, depthTest: false, transparent: true })),
      )
    }
    const dot = (p: T.Vector3Like, color: number) => {
      const n = new T.Mesh(
        new T.SphereGeometry(0.055, 8, 6),
        new T.MeshBasicMaterial({ color, depthTest: false, transparent: true }),
      )
      n.position.copy(p)
      this.overlay.add(n)
    }
    if (flags.includes('Colliders')) lines(ph.world.debugRender().vertices, 0x3ee598)
    if (flags.includes('Contacts')) ph.contacts.forEach((v) => dot(v, 0xff2222))
    ph.bodies.forEach((b, id) => {
      const pos = new T.Vector3().copy(b.translation()),
        p = ph.config.get(id)!.physics
      if (flags.includes('Center')) dot(b.worldCom(), 0xffaa00)
      function arrow(name: string, v: T.Vector3Like, c: number) {
        const d = new T.Vector3().copy(v),
          l = d.length()
        if (flags.includes(name) && l)
          return new T.ArrowHelper(d.normalize(), pos, Math.min(4, l * 0.3), c)
      }
      for (const a of [
        arrow('Velocity', b.linvel(), 0x4affff),
        arrow('Force', b.userForce(), 0xffaa22),
        arrow(
          'Gravity',
          new T.Vector3().copy(ph.world.gravity).multiplyScalar(p.gravityScale),
          0xff5577,
        ),
      ])
        if (a) this.overlay.add(a)
      const target = ph.bodies.get(p.target)
      if (flags.includes('Joints') && target)
        lines([...pos.toArray(), ...new T.Vector3().copy(target.translation()).toArray()], 0xffff00)
    })
  }
}
