import { aviationModel, track } from '../../modules/aviation/view'
import { coupledModel } from '../multiphysics/models'
import { energyModel } from '../../modules/energy/view'
import { transportModel, follow } from '../../modules/transportation/view'
import { safetyModel } from '../../modules/safety/view'
import { buildingModel } from '../../modules/building/view'
import { robotModel } from '../../modules/robotics/view'
import { component } from '../../modules/electrical/circuit'
import { electricModel } from '../../modules/electrical/view'
import { model as fluidModel } from '../../modules/fluid/view'
import { isPart } from '../../modules/fluid/design'
import { display } from '../../modules/industrial/models'
import { animatePart } from '../../modules/mechanical/models'
import { Runtime } from '../simulation/Runtime'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { get, set, edit, useEditor } from '../../stores/editor'
import { camera, select, download } from '../project/actions'
import type { Item, V } from '../project/model'
import { build, apply, dispose } from './geometry'
export type Tool = 'select' | 'translate' | 'rotate' | 'scale'

export class Stage {
  scene = new T.Scene()
  renderer = new T.WebGLRenderer({ antialias: true })
  perspective = new T.PerspectiveCamera(45, 1, 0.01, 5000)
  ortho = new T.OrthographicCamera(-5, 5, 5, -5, 0.01, 5000)
  cam: T.PerspectiveCamera | T.OrthographicCamera = this.perspective
  grid = new T.GridHelper(200, 200, 0x496887, 0x25354a)
  axes = new T.AxesHelper(3)
  nodes = new Map<string, T.Object3D>()
  runtime = new Runtime(this.scene, this.nodes)
  boxes: T.BoxHelper[] = []
  orbit: OrbitControls
  gizmo: TransformControls
  tool: Tool = 'select'
  resize: ResizeObserver
  unsub: () => void
  frame = 0
  frames = 0
  last = performance.now()
  goal?: { eye: T.Vector3; target: T.Vector3 }
  drag = false
  start?: T.Matrix4
  previous = new Map<string, Item>()
  stats: (s: string) => void
  constructor(el: HTMLElement, stats: (s: string) => void) {
    this.stats = stats
    const r = this.renderer,
      c = r.domElement
    el.append(c)
    r.setPixelRatio(Math.min(2, devicePixelRatio))
    r.localClippingEnabled = true
    r.shadowMap.enabled = true
    r.setClearColor(0x101c2c)
    const sun = new T.DirectionalLight(0xfff4dd, 3)
    sun.position.set(7, 12, 6)
    sun.castShadow = true
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 })
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.bias = -0.0003
    const floor = new T.Mesh(new T.PlaneGeometry(200, 200), new T.ShadowMaterial({ opacity: 0.42 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    floor.position.y = -0.004
    this.scene.add(this.grid, this.axes, sun, floor, new T.HemisphereLight(0xf1fbff, 0x526689, 2))
    const orbit = (this.orbit = new OrbitControls(this.cam, c))
    orbit.mouseButtons = { LEFT: null, MIDDLE: T.MOUSE.PAN, RIGHT: T.MOUSE.ROTATE }
    orbit.addEventListener('start', () => (this.goal = undefined))
    orbit.addEventListener('end', () => this.storeView())
    const g = (this.gizmo = new TransformControls(this.cam, c))
    g.setSize(0.8)
    this.scene.add(g.getHelper())
    g.addEventListener('mouseDown', () => {
      orbit.enabled = false
      this.drag = true
      this.start = g.object!.matrixWorld.clone().invert()
    })
    g.addEventListener('mouseUp', () => {
      orbit.enabled = true
      const { project, selection } = get(),
        target = g.object!
      target.updateMatrixWorld()
      const delta = target.matrixWorld.clone().multiply(this.start!)
      this.drag = false
      edit({
        objects: project.objects.map((o) => {
          if (!selection.includes(o.id) || o.locked) return o
          const n = this.nodes.get(o.id)!
          if (n !== target) n.applyMatrix4(delta)
          return {
            ...o,
            position: n.position.toArray(),
            rotation: [n.rotation.x, n.rotation.y, n.rotation.z].map(T.MathUtils.radToDeg) as V,
            scale: n.scale.toArray().map((x) => Math.max(0.001, x)) as V,
          }
        }),
      })
    })
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || g.axis || this.drag) return
      const b = c.getBoundingClientRect(),
        ray = new T.Raycaster()
      ray.setFromCamera(
        new T.Vector2((2 * (e.clientX - b.x)) / b.width - 1, 1 - (2 * (e.clientY - b.y)) / b.height),
        this.cam,
      )
      let hit: T.Object3D | undefined = ray.intersectObjects(
        [...this.nodes.values()].filter((n) => n.visible),
      )[0]?.object
      while (hit && hit.parent !== this.scene) hit = hit.parent ?? undefined
      if (hit) select(hit.userData.id, e.shiftKey || e.ctrlKey)
      else set({ selection: [] })
    })
    this.resize = new ResizeObserver(() => this.size())
    this.resize.observe(el)
    this.unsub = useEditor.subscribe((s, old) => {
      if (s.run === 'ready' && old.run !== 'ready') this.runtime.reset()
      if (s.project.view !== old.project.view) this.restore()
      if (
        s.project.objects !== old.project.objects ||
        s.selection !== old.selection ||
        s.run !== old.run
      )
        this.sync()
    })
    this.restore()
    this.sync()
    this.loop()
  }
  size() {
    const el = this.renderer.domElement.parentElement!,
      w = Math.max(1, el.clientWidth),
      h = Math.max(1, el.clientHeight)
    this.renderer.setSize(w, h, false)
    this.perspective.aspect = w / h
    this.ortho.left = (-5 * w) / h
    this.ortho.right = (5 * w) / h
    this.cam.updateProjectionMatrix()
  }
  restore() {
    const v = get().project.view
    this.grid.visible = v.grid
    this.axes.visible = v.axis
    this.gizmo.setTranslationSnap(v.snap ? 0.25 : null)
    this.cam = this.orbit.object = this.gizmo.camera = v.ortho ? this.ortho : this.perspective
    this.cam.position.fromArray(v.eye)
    this.cam.zoom = v.zoom
    this.orbit.target.fromArray(v.target)
    this.size()
    this.orbit.update()
  }
  storeView() {
    camera({
      eye: this.cam.position.toArray(),
      target: this.orbit.target.toArray(),
      zoom: this.cam.zoom,
      ortho: this.cam === this.ortho,
    })
  }
  capture() {
    this.renderer.render(this.scene, this.cam)
    return this.renderer.domElement.toDataURL('image/jpeg', 0.8)
  }
  view(action: string) {
    const { selection, project } = get()
    if (action === 'png') {
      this.renderer.render(this.scene, this.cam)
      download(project.name + '.png', this.renderer.domElement.toDataURL())
      return
    }
    if (action === 'ortho' || action === 'perspective') {
      camera({ ortho: action === 'ortho', zoom: 1 })
      if (action === 'ortho') return
    }
    let target = this.orbit.target.clone(),
      dir = this.cam.position.clone().sub(target),
      d = dir.length()
    if (action === 'all' || action === 'focus') {
      const box = new T.Box3()
      this.nodes.forEach((n, k) => {
        if (n.visible && (action === 'all' || selection.includes(k))) box.expandByObject(n)
      })
      if (box.isEmpty()) return
      target = box.getCenter(target)
      d = Math.max(
        1,
        (box.getSize(new T.Vector3()).length() * 1.55) / Math.min(1, this.perspective.aspect),
      )
      if (this.cam === this.ortho) {
        this.cam.zoom = 12 / d
        this.cam.updateProjectionMatrix()
      }
    }
    if (action === 'top') dir.set(0, 1, 0.00001)
    if (action === 'side') dir.set(1, 0, 0)
    if (action === 'front') dir.set(0, 0, 1)
    if (action === 'reset' || action === 'perspective') {
      dir.set(6, 4, 8)
      if (action === 'reset') {
        target.set(0, 1, 0)
        d = dir.length()
        camera({ ortho: false, zoom: 1 })
      }
    }
    this.goal = { target, eye: dir.normalize().multiplyScalar(d).add(target) }
  }
  sync() {
    const { project, selection, run } = get()
    this.gizmo.detach()
    this.boxes.forEach(dispose)
    this.boxes = []
    const fluidChanged =
      project.objects.some((o) => o.line && this.previous.get(o.id) !== o) ||
      [...this.previous.values()].some((o) => o.line && !project.objects.includes(o))
    const next = new Map(project.objects.map((o) => [o.id, o]))
    for (const [key, node] of this.nodes)
      if (!next.has(key)) {
        dispose(node)
        this.nodes.delete(key)
      }
    for (const o of project.objects) {
      let n = this.nodes.get(o.id)
      if (
        !n ||
        this.previous.get(o.id)?.air !== o.air ||
        this.previous.get(o.id)?.coupled !== o.coupled ||
        this.previous.get(o.id)?.power !== o.power ||
        this.previous.get(o.id)?.transit !== o.transit ||
        (o.transit?.road &&
          [o.transit.road.from, o.transit.road.to].some(
            (k) => this.previous.get(k)?.position !== next.get(k)?.position,
          )) ||
        this.previous.get(o.id)?.safety !== o.safety ||
        this.previous.get(o.id)?.building !== o.building ||
        this.previous.get(o.id)?.robot !== o.robot ||
        (o.line && fluidChanged) ||
        this.previous.get(o.id)?.kind !== o.kind ||
        this.previous.get(o.id)?.electric?.door !== o.electric?.door ||
        this.previous.get(o.id)?.drive !== o.drive ||
        this.previous.get(o.id)?.equipment !== o.equipment ||
        (this.previous.get(o.id)?.position !== o.position && o.drive.cut)
      ) {
        if (n) dispose(n)
        n = o.coupled
          ? coupledModel(o)
          : o.power
            ? energyModel(o)
            : o.air
              ? aviationModel(o)
              : o.transit
                ? transportModel(o, next)
                : o.safety
                  ? safetyModel(o)
                  : o.building
                    ? buildingModel(o)
                    : o.robot
                      ? robotModel(o)
                      : component(o)
                        ? electricModel(o)
                        : isPart(o)
                          ? fluidModel(o, next)
                          : build(o)
        n.userData.id = o.id
        this.nodes.set(o.id, n)
        this.scene.add(n)
      }
      if (run === 'ready') {
        if (o.safety) {
          const trail = n.getObjectByName('walkPath')
          if (trail) {
            trail.visible = true
            trail.position.set(0, 0, 0)
            trail.rotation.y = 0
          }
          const beacon = n.getObjectByName('beacon')
          if (beacon) beacon.visible = false
        }
        if (n.getObjectByName('lamp'))
          display(
            n,
            o,
            0,
            0,
            Math.min(o.equipment.initial, o.equipment.capacity),
            false,
            o.equipment.fault,
            false,
          )
        if (n.getObjectByName('rotor')) animatePart(n, o, 0)
      }
      apply(n, o)
      if (o.transit?.road) {
        n.position.set(0, 0, 0)
        n.rotation.set(0, 0, 0)
        n.scale.setScalar(1)
      }
      if (run === 'ready' && o.transit?.car) this.runtime.transport.resetPose(n)
      if (o.visible && selection.includes(o.id)) {
        const h = new T.BoxHelper(n, 0x42e4ff)
        this.scene.add(h)
        this.boxes.push(h)
        if (
          !o.transit?.road &&
          !(o.line?.from || o.line?.to) &&
          !o.locked &&
          this.tool !== 'select' &&
          run === 'ready' &&
          selection.at(-1) === o.id
        ) {
          this.gizmo.setMode(this.tool)
          this.gizmo.attach(n)
        }
      }
    }
    this.previous = next
  }
  loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    if (this.goal) {
      this.cam.position.lerp(this.goal.eye, 0.2)
      this.orbit.target.lerp(this.goal.target, 0.2)
      if (
        this.cam.position.distanceTo(this.goal.eye) < 0.001 &&
        this.orbit.target.distanceTo(this.goal.target) < 0.001
      ) {
        this.goal = undefined
        this.storeView()
      }
    }
    this.orbit.update()
    this.runtime.tick()
    const { page, project, run } = get()
    if (page === 'aviation' && run !== 'ready')
      track(
        this.cam,
        this.orbit.target,
        project,
        this.runtime.aviation.states.get(get().selection.at(-1) ?? '') ??
          this.runtime.aviation.states.values().next().value,
      )
    if (page === 'transport' && run !== 'ready')
      follow(
        this.cam,
        this.orbit.target,
        project.mobility.camera,
        this.runtime.transport,
        get().selection.at(-1),
      )
    if (page === 'safety' && run !== 'ready' && project.training.camera !== 'Orbit') {
      const worker = this.runtime.safety.workers.values().next().value
      if (worker) {
        const dir = worker.dir.clone(),
          first = project.training.camera === 'First person'
        this.cam.position.copy(worker.pos).addScaledVector(dir, first ? 0.32 : -3)
        this.cam.position.y += first ? 1.58 : 2.8
        this.orbit.target.copy(worker.pos).addScaledVector(dir, 2)
        this.orbit.target.y += first ? 1.5 : 1
        this.cam.lookAt(this.orbit.target)
      }
    }
    this.boxes.forEach((b) => b.update())
    this.renderer.render(this.scene, this.cam)
    this.frames++
    const now = performance.now()
    if (now - this.last > 500) {
      set({ fps: Math.round((1000 * this.frames) / (now - this.last)) })
      this.frames = 0
      this.last = now
      let v = 0,
        t = 0
      this.nodes.forEach((n) =>
        n.traverse((c) => {
          if (c instanceof T.Mesh) {
            const count = c.geometry.attributes.position.count
            v += count
            t += (c.geometry.index?.count ?? count) / 3
          }
        }),
      )
      this.stats(
        'V ' +
          v +
          '   △ ' +
          t +
          '   ◉ ' +
          this.cam.position
            .toArray()
            .map((x) => x.toFixed(1))
            .join(', '),
      )
    }
  }
  destroy() {
    this.runtime.destroy()
    cancelAnimationFrame(this.frame)
    this.resize.disconnect()
    this.unsub()
    this.orbit.dispose()
    this.gizmo.detach()
    this.gizmo.dispose()
    dispose(this.scene)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
