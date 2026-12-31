import { flags } from '../../core/lab/cases/86'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { SceneFrame } from '../../core/lab/cases/91'

export function createYard(canvas: HTMLCanvasElement, stage: number) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true })
  gl.setPixelRatio(Math.min(2, window.devicePixelRatio))
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 150)
  const controls = new OrbitControls(camera, canvas)
  controls.minZoom = 0.55
  controls.maxZoom = 4
  controls.maxPolarAngle = 1.53
  scene.background = new T.Color(0x081323)
  const grid = new T.GridHelper(80, 80, 0x2a4760, 0x13273b)
  grid.position.y = -0.34
  scene.add(grid, new T.HemisphereLight(0xeaf9ff, 0x819ab7, 1.8))
  for (const [x, y, z, tint, power] of [
    [-4, 11, 7, 0xfff4e0, 2.1],
    [3, 5, -8, 0x79ccff, 2.7],
    [8, 4, 4, 0xb5d8ff, 1],
  ]) {
    const light = new T.DirectionalLight(tint, power)
    light.position.set(x, y, z)
    scene.add(light)
  }
  const metal = (color: number, m = 0.23) =>
    new T.MeshStandardMaterial({ color, metalness: m, roughness: 0.38 })
  const steel = metal(0xb5c7d9, 0.5),
    dark = metal(0x1c3146),
    base = metal(0x273d54),
    aqua = metal(0x14b8bc),
    gold = metal(0xffab49)
  function make(geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
    const o = new T.Mesh(geo, mat)
    o.position.set(x, y, z)
    scene.add(o)
    return o
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: T.Material) =>
    make(new T.BoxGeometry(w, h, d), mat, x, y, z)
  const cylinder = (x: number, y: number, z: number, r: number, h: number, mat: T.Material) =>
    make(new T.CylinderGeometry(r, r, h, 48), mat, x, y, z)
  const updates: ((x: SceneFrame) => void)[] = []
  box(0, -0.16, 0, 12, 0.3, 7.9, base)
  box(0, -0.22, 0, 12.05, 0.035, 7.95, aqua)
  for (let i = -5; i <= 5; i++) box(i, 0, 0, 0.018, 0.01, 7.85, dark)
  for (let i = -3; i <= 3; i++) box(0, 0, i, 11.96, 0.01, 0.018, dark)
  for (const x of [-5.76, 5.76]) box(x, 0.015, 0, 0.05, 0.02, 7.55, steel)
  for (const z of [-3.75, 3.75]) box(0, 0.015, z, 11.54, 0.02, 0.05, steel)
  function vessel(x: number, isWater: boolean) {
    const z = -1.15,
      r = 1.06,
      h = 3.1,
      liquid = metal(isWater ? 0x1b99ec : 0xf08236, 0.05)
    cylinder(x, 0.12, z, r + 0.13, 0.22, dark)
    cylinder(x, 0.27, z, r + 0.03, 0.15, steel)
    const core = cylinder(x, 0.34, z, r - 0.035, h, liquid)
    const glass = new T.MeshStandardMaterial({
      color: 0x85c6e3,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    })
    cylinder(x, 1.89, z, r, h, glass)
    for (let i = 0; i <= 4; i++) {
      const ring = make(new T.TorusGeometry(r, 0.031, 8, 56), steel, x, 0.34 + (i * h) / 4, z)
      ring.rotation.x = Math.PI / 2
    }
    for (const dx of [-1, 1]) box(x + r * dx, 1.89, z, 0.065, h, 0.085, steel)
    cylinder(x, 3.5, z, r + 0.02, 0.15, steel)
    cylinder(x, 3.61, z, 0.4, 0.1, dark)
    cylinder(x, 3.69, z, 0.32, 0.08, steel)
    box(x, 1.86, z + r, 0.1, 3, 0.06, dark)
    for (let i = 0; i < 11; i++)
      box(x, 0.4 + i * 0.29, z + r + 0.04, i % 5 === 0 ? 0.27 : 0.13, 0.026, 0.028, steel)
    updates.push((f) => {
      const level = Math.min(1, Math.max(0, (isWater ? f.waterPct : f.heatPct) / 100))
      core.scale.y = Math.max(0.00001, level)
      core.position.y = 0.34 + (h * level) / 2
    })
  }
  vessel(-4.15, true)
  vessel(-1.48, false)
  box(2.5, 0.14, -1.58, 4.75, 0.26, 2.15, dark)
  for (let i = 0; i < 4; i++) {
    const x = 0.86 + i * 1.1
    box(x, 1.39, -1.58, 1.05, 2.3, 1.72, steel)
    box(x, 1.35, -0.705, 0.88, 2.02, 0.055, base)
    for (let j = 0; j < 7; j++) box(x, 1.74 + 0.065 * j, -0.66, 0.7, 0.032, 0.06, dark)
    box(x, 1.45, -0.65, 0.44, 0.24, 0.05, dark)
    box(x, 1.45, -0.615, 0.32, 0.105, 0.03, aqua)
    box(x, 0.87, -0.65, 0.35, 0.79, 0.04, dark)
    const bar = box(x, 0.5, -0.62, 0.24, 0.7, 0.04, metal(0x35dbac))
    updates.push((f) => {
      bar.position.y = 0.51 + (0.35 * f.soc) / 100
      bar.scale.y = f.soc / 100
    })
  }
  box(2.5, 2.58, -1.58, 4.54, 0.13, 1.92, dark)
  box(2.5, 2.46, -0.7, 4.36, 0.05, 0.05, gold)
  if (stage >= 92) {
    const blue = metal(0x087aa2),
      lime = metal(0x56e4bc),
      orange = metal(0xe06624)
    for (const [x, water] of [
      [-4.15, true],
      [-1.48, false],
    ] as const) {
      const pipe = metal(water ? 0x1f9bea : 0xff7824)
      box(x, 0.12, 2, 2.04, 0.23, 2.32, dark)
      box(x, 0.26, 2, 1.9, 0.06, 2.2, steel)
      const lamp = box(x, 0.18, 3.17, 1.2, 0.08, 0.06, lime)
      for (const dx of [-0.46, 0.46]) {
        const a = x + dx
        cylinder(a, 0.58, 0.56, 0.104, 1.68, pipe).rotation.x = Math.PI / 2
        for (const z of [0.19, 0.92]) cylinder(a, 0.58, z, 0.15, 0.085, steel).rotation.x = Math.PI / 2
      }
      if (water) {
        cylinder(x - 0.4, 0.85, 1.97, 0.46, 1.18, blue).rotation.x = Math.PI / 2
        for (let j = 0; j < 12; j++) {
          const theta = (j * Math.PI) / 6
          box(
            x - 0.4 + Math.cos(theta) * 0.465,
            0.85 + Math.sin(theta) * 0.465,
            1.98,
            0.064,
            0.055,
            0.96,
            blue,
          )
        }
        cylinder(x - 0.4, 0.85, 2.6, 0.42, 0.095, dark).rotation.x = Math.PI / 2
        cylinder(x - 0.4, 0.85, 2.68, 0.24, 0.08, steel).rotation.x = Math.PI / 2
        cylinder(x + 0.44, 0.76, 1.97, 0.32, 0.97, blue)
        for (const y of [0.41, 0.8, 1.16]) cylinder(x + 0.44, y, 1.97, 0.37, 0.08, steel)
        box(x, 0.72, 1.98, 0.58, 0.22, 0.24, blue)
      } else {
        box(x, 0.89, 2, 1.67, 1.18, 1.72, steel)
        box(x, 0.86, 2.88, 1.56, 0.83, 0.08, base)
        for (let i = 0; i < 8; i++) box(x, 0.56 + i * 0.085, 2.94, 1.41, 0.035, 0.06, orange)
        cylinder(x, 1.53, 2, 0.68, 0.1, dark)
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3
          box(x + 0.33 * Math.cos(a), 1.6, 2 + 0.33 * Math.sin(a), 0.47, 0.05, 0.155, steel).rotation.y =
            -a + 0.3
        }
        cylinder(x, 1.64, 2, 0.14, 0.055, base)
      }
      updates.push((h) => {
        const on = (water ? h.pump : h.hp) > 1e-8
        lamp.material = on ? lime : dark
        pipe.emissive.setHex(on ? (water ? 0x006399 : 0x883300) : 0)
      })
    }
  }
  if (stage >= 93) {
    const panel = metal(0x134892, 0.08),
      light = metal(0x43e4ae)
    const slab = new T.Group()
    slab.position.set(2.35, 1.22, 1.95)
    slab.rotation.x = 0.32
    scene.add(slab)
    function tile(x: number, z: number, w: number, d: number, y: number, material: T.Material) {
      const m = box(x, y, z, w, 0.055, d, material)
      slab.add(m)
    }
    tile(0, 0, 4.55, 2.43, 0, steel)
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) tile((i - 3.5) * 0.56, (j - 1.5) * 0.59, 0.525, 0.555, 0.055, panel)
    for (const x of [0.38, 2.35, 4.3])
      for (const z of [1, 2.88]) {
        const height = 1.22 - (z - 1.95) * 0.33
        box(x, height / 2, z, 0.095, height, 0.095, steel)
        box(x, 0.1, z, 0.36, 0.18, 0.38, dark)
      }
    box(5.15, 0.9, 0.3, 0.68, 1.8, 1.15, steel)
    box(5.15, 1, 0.89, 0.55, 1.2, 0.07, base)
    box(5.15, 1.22, 0.94, 0.36, 0.18, 0.04, light)
    cylinder(5.15, 1.97, 0.3, 0.115, 0.34, light)
    for (let i = 0; i < 3; i++) box(5.15, 0.67 + 0.09 * i, 0.945, 0.4, 0.035, 0.04, steel)
    updates.push((f) => {
      panel.emissive.setRGB(0.006, 0.08, 0.27).multiplyScalar(Math.min(1.4, f.pv / 40))
      light.color.setHex(f.offline ? 0xff802f : 0x35d4ac)
      light.emissive.setHex(f.offline ? 0xb23801 : 0x047451)
    })
  }
  if (stage >= 94) {
    const alert = metal(0xff5338)
    cylinder(-0.1, 0.5, 3.37, 0.1, 1, dark)
    cylinder(-0.1, 1.16, 3.37, 0.15, 0.32, alert)
    updates.push((h) => {
      const bad = flags(h).some(Boolean)
      alert.emissive.setHex(bad ? 0xd52c10 : 0)
      alert.color.setHex(bad ? 0xff5338 : 0x578392)
    })
  }
  const locations = [
    [-4.15, 1.55, -0.8],
    [-1.48, 1.55, -0.8],
    [2.5, 1.3, -1.58],
    [2.35, 1.2, 1.95],
    [-2.75, 0.95, 2],
  ]
  function focus(id: number) {
    const [x, y, z] = locations[id]
    controls.target.set(x, y, z)
    camera.position.set(x + 3, y + 6, z + 16)
    camera.zoom = id === 4 ? 2.2 : 2
    camera.updateProjectionMatrix()
    controls.update()
    draw()
  }
  function png() {
    draw()
    return canvas.toDataURL('image/png')
  }
  function draw() {
    gl.render(scene, camera)
  }
  function home() {
    camera.position.set(6, 10, 16)
    camera.zoom = 1
    controls.target.set(0, 1, 0)
    camera.updateProjectionMatrix()
    controls.update()
    draw()
  }
  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    gl.setSize(w, h, false)
    const aspect = w / h,
      half = Math.max(4.85, 7.5 / aspect)
    camera.top = half
    camera.bottom = -half
    camera.left = -aspect * half
    camera.right = aspect * half
    camera.updateProjectionMatrix()
    draw()
  }
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  controls.addEventListener('change', draw)
  home()
  size()
  return {
    home,
    focus,
    png,
    update(f: SceneFrame) {
      updates.forEach((fn) => fn(f))
      draw()
    },
    dispose() {
      observer.disconnect()
      controls.dispose()
      const mats = new Set<T.Material>()
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose()
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m)
        }
      })
      mats.forEach((m) => m.dispose())
      gl.dispose()
    },
  }
}
