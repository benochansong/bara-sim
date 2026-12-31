import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export function createRig(
  canvas: HTMLCanvasElement,
  count: number,
  sensor: number,
  pick: (i: number) => void,
) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.05, 100)
  const controls = new OrbitControls(camera, canvas)
  const metal = (color: number, m = 0.32) =>
    new T.MeshStandardMaterial({ color, metalness: m, roughness: 0.33 })
  const blue = metal(0x1d79ae),
    teal = metal(0x15adbd),
    black = metal(0x273b54),
    steel = metal(0x99b6ce, 0.52),
    gold = metal(0xff9731),
    silver = metal(0xc9e4fc, 0.55)
  const grid = new T.GridHelper(36, 48, 0x315d88, 0x1b354d)
  scene.add(grid, new T.HemisphereLight(0xdbeaff, 0x607586, 1.65))
  for (const [x, y, z, color, power] of [
    [5, 9, 6, 0xffffff, 2.5],
    [-4, 5, -4, 0x53b6ff, 3],
    [-5, 1, 3, 0x81d3fe, 1],
  ]) {
    const light = new T.DirectionalLight(color, power)
    light.position.set(x, y, z)
    scene.add(light)
  }
  function mesh(
    parent: T.Object3D,
    geometry: T.BufferGeometry,
    material: T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const o = new T.Mesh(geometry, material)
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  const pad = new RoundedBoxGeometry(3.3, 0.38, 1.86, 2, 0.07),
    base = new RoundedBoxGeometry(4.4, 0.32, 2.56, 2, 0.08)
  mesh(scene, base, black, 0, 0.16, 0)
  const bolt = new T.CylinderGeometry(0.08, 0.08, 0.09, 6),
    foot = new T.CylinderGeometry(0.19, 0.2, 0.09, 20)
  for (const x of [-1.93, 1.93]) for (const z of [-1, 1]) mesh(scene, bolt, steel, x, 0.365, z)
  mesh(scene, new T.BoxGeometry(4.16, 0.05, 0.02), teal, 0, 0.17, 1.28)
  const spine = Array.from({ length: 129 }, (_, i) => {
    const a = (i * Math.PI) / 8
    return new T.Vector3(0.134 * Math.cos(a), i / 128, 0.134 * Math.sin(a))
  })
  const coil = new T.TubeGeometry(new T.CatmullRomCurve3(spine), 128, 0.029, 7, false)
  const pitch = 1.44,
    y0 = 0.13
  const plateEdge = new T.EdgesGeometry(new T.BoxGeometry(3.3, 0.38, 1.86)),
    wire = new T.LineBasicMaterial({ color: 0x82caff, transparent: true, opacity: 0.42 })
  const pads = new T.Group(),
    ghosts = new T.Group()
  scene.add(pads, ghosts)
  const stages = Array.from({ length: count }, (_, i) => {
    const y = y0 + pitch * (i + 1)
    const group = new T.Group()
    group.position.y = y
    group.userData.index = i
    pads.add(group)
    const body = mesh(group, pad, blue, 0, 0, 0)
    mesh(group, new T.BoxGeometry(3.05, 0.064, 0.014), i === sensor ? gold : teal, 0, -0.02, 0.93)
    if (i === sensor) {
      mesh(group, new RoundedBoxGeometry(0.38, 0.2, 0.34, 2, 0.03), gold, 0.75, 0.29, 0.38)
      mesh(group, bolt, black, 0.75, 0.422, 0.38)
    }
    const rest = new T.LineSegments(plateEdge, wire)
    rest.position.y = y
    ghosts.add(rest)
    const springs = []
    for (const x of [-1.25, 1.25])
      for (const z of [-0.61, 0.61]) {
        mesh(group, bolt, steel, x, 0.219, z)
        mesh(group, foot, black, x, -0.225, z)
        mesh(i ? pads.children[i - 1] : scene, foot, black, x, i ? 0.225 : 0.36, z)
        const tube = mesh(scene, coil, silver, 0, 0, 0)
        tube.matrixAutoUpdate = false
        tube.frustumCulled = false
        springs.push({ x, z, tube })
      }
    return { group, body, springs, y }
  })
  const draw = () => gl.render(scene, camera)
  controls.addEventListener('change', draw)
  controls.enablePan = false
  controls.maxPolarAngle = Math.PI * 0.49
  function home() {
    controls.target.set(0, (pitch * count) / 2 + 0.24, 0)
    const distance = Math.max((count * pitch + 2.1) * 1.86, 11 / camera.aspect, 8)
    camera.position
      .copy(controls.target)
      .add(new T.Vector3(5, 3.2, 10).normalize().multiplyScalar(distance))
    controls.update()
    draw()
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w < 1 || h < 1) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    gl.setSize(w, h, false)
    home()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const ray = new T.Raycaster()
  let pressed = new T.Vector2()
  function down(e: PointerEvent) {
    pressed.set(e.clientX, e.clientY)
  }
  function up(e: PointerEvent) {
    if (pressed.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4) return
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - box.left)) / box.width - 1,
        1 - (2 * (e.clientY - box.top)) / box.height,
      ),
      camera,
    )
    const hit = ray.intersectObject(pads, true)[0]
    if (hit) pick(hit.object.parent!.userData.index)
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointerup', up)
  return {
    home,
    update(dx: number[], active: number, ghost: boolean) {
      ghosts.visible = ghost
      stages.forEach(({ group, body, springs, y }, i) => {
        group.position.x = dx[i]
        body.material = i === active ? teal : blue
        const lower = dx[i - 1] ?? 0
        for (const { x, z, tube } of springs) {
          // A shear transform keeps each helix attached to the two translating seats.
          tube.matrix.set(
            1,
            dx[i] - lower,
            0,
            x + lower,
            0,
            pitch - 0.5,
            0,
            y - pitch + 0.25,
            0,
            0,
            1,
            z,
            0,
            0,
            0,
            1,
          )
          tube.matrixWorldNeedsUpdate = true
        }
      })
      draw()
    },
    png: () => {
      draw()
      return canvas.toDataURL('image/png')
    },
    dispose() {
      observer.disconnect()
      controls.dispose()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
      const geometries = new Set<T.BufferGeometry>(),
        materials = new Set<T.Material>([blue, teal, gold])
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          geometries.add(o.geometry)
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
        }
      })
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      gl.dispose()
    },
  }
}
