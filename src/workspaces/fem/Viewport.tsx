import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Solution } from '../../core/fem/engine'
import { dofs, xyz, type Mesh } from '../../core/fem/model'
import { useT } from '../../stores/editor'
export const fields = [
  'Mesh',
  'von Mises · Pa',
  'Displacement · m',
  'Principal max · Pa',
  'Strain xx / axial',
  'Energy · J',
  'FoS · yield',
  'Axial · N',
  'Moment · Nm',
  'Aspect',
  'Reaction · N',
  'Mode',
]
export const fmt = (v: number) => Number(v.toPrecision(6)).toString()
export type Pick = { node: boolean; index: number }
type Props = {
  m: Mesh
  r?: Solution
  scale: number
  pick: (p: Pick) => void
  field: number
  mode: number
}
export default function Viewport({ m, r, scale, pick, field, mode }: Props) {
  const ref = useRef<HTMLDivElement>(null),
    t = useT(),
    [wire, W] = useState(true),
    [labels, L] = useState(false),
    [animate, A] = useState(false),
    [cut, C] = useState(1),
    [opacity, O] = useState(1)
  const values = m.elements.map((e, i) => {
    const a = r?.elements[i]
    if (!a || !r) return null
    return [
      null,
      a.vm,
      e.reduce((s, j) => s + r.displacement[j], 0) / e.length,
      a.principal[2],
      a.strain[0],
      a.energy,
      a.fos,
      a.axial,
      a.moment,
      a.aspect,
      null,
      null,
    ][field]
  })
  const defined = values.filter((v): v is number => typeof v === 'number'),
    lo = Math.min(...defined),
    hi = Math.max(...defined)
  useEffect(() => {
    const host = ref.current!
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    host.appendChild(renderer.domElement)
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.001, 100)
    const controls = new OrbitControls(camera, renderer.domElement)
    const d = dofs[m.kind],
      dim = xyz(m),
      nodes = m.nodes.map((a) => new T.Vector3(...a)),
      box = new T.Box3().setFromPoints(nodes),
      center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3()).length() || 1
    const modal = field === 11 ? r?.modes[mode] : undefined
    const v = field === 11 ? modal?.shape : r?.u
    const movement = nodes.map(
      (_, i) => new T.Vector3(...Array.from({ length: dim }, (_, j) => v?.[i * d + j] ?? 0)),
    )
    const mag = modal ? size * 0.15 : scale
    const original = nodes.map((p) => p.clone().sub(center).divideScalar(size))
    const def = movement.map((p) => p.multiplyScalar(mag / size))
    const radius = Math.max(0.55, ...original.map((p, i) => p.clone().add(def[i]).length()))
    controls.target.set(0, 0, 0)
    camera.position.fromArray(dim === 3 ? [2, 1.5, 3] : [0, 0, 4])
    camera.position.multiplyScalar(radius)
    camera.far = radius * 20
    controls.update()
    const verts: number[] = [],
      id: number[] = [],
      edges: number[] = [],
      colors: number[] = [],
      nodeColors: number[] = [],
      pointIndices: number[] = [],
      line = m.elements[0].length === 2
    const edgeSet = new Set<string>()
    m.elements.forEach((e, i) => {
      if (
        cut < 1 &&
        e.reduce((s, j) => s + nodes[j].x, 0) / e.length > box.min.x + (box.max.x - box.min.x) * cut
      )
        return
      const [a, b, c, z] = e,
        val = values[i],
        color =
          val == null
            ? new T.Color('#549ed4')
            : new T.Color().setHSL(0.64 * (1 - (hi === lo ? 0.5 : (val - lo) / (hi - lo))), 0.85, 0.55)
      const faces = line ? e : e.length === 3 ? e : [a, b, c, a, b, z, b, c, z, c, a, z]
      for (const j of faces) {
        verts.push(j)
        colors.push(...color.toArray())
      }
      for (let k = 0; k < faces.length / (line ? 2 : 3); k++) id.push(i)
      for (const j of e)
        for (const k of e)
          if (j < k && !edgeSet.has(j + '-' + k)) {
            edges.push(j, k)
            edgeSet.add(j + '-' + k)
          }
    })
    const fixed = new Set(m.locks.map((a) => a[0]))
    original.forEach((_, j) => {
      pointIndices.push(j)
      nodeColors.push(...new T.Color(fixed.has(j) ? '#fbb864' : '#ade1ff').toArray())
    })
    function geo(indices: number[], c?: number[]) {
      const g = new T.BufferGeometry()
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          indices.flatMap((j) => original[j].toArray()),
          3,
        ),
      )
      if (c) g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
      return g
    }
    const g = geo(verts, colors),
      e = geo(edges),
      p = geo(pointIndices, nodeColors)
    const body = line
      ? new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true }))
      : new T.Mesh(
          g,
          new T.MeshBasicMaterial({
            vertexColors: true,
            side: T.DoubleSide,
            transparent: opacity < 1,
            opacity,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
          }),
        )
    const outline = new T.LineSegments(
      e,
      new T.LineBasicMaterial({ color: '#071525', transparent: true, opacity: 0.65 }),
    )
    const dots = new T.Points(
      p,
      new T.PointsMaterial({ vertexColors: true, size: line ? 9 : 5, sizeAttenuation: false }),
    )
    scene.add(body, dots)
    if (wire && !line) scene.add(outline)
    if (r && scale !== 0)
      scene.add(
        new T.LineSegments(
          geo(edges),
          new T.LineBasicMaterial({ color: '#aac8df', transparent: true, opacity: 0.25 }),
        ),
      )
    const arrows = new Map<number, T.Vector3>()
    const rows =
      field === 10 && r
        ? r.reactions.flatMap((v, i) => (v ? [[Math.floor(i / d), i % d, v]] : []))
        : m.loads
    for (const [i, k, val] of rows)
      if (k >= 0 && Number.isInteger(k) && k < dim && original[i]) {
        const v = arrows.get(i) ?? new T.Vector3()
        v.setComponent(k, v.getComponent(k) + val)
        arrows.set(i, v)
      }
    const peak = Math.max(...Array.from(arrows.values(), (v) => v.length()))
    arrows.forEach((v, i) => {
      const h = v.length()
      if (h && arrows.size < 250)
        scene.add(
          new T.ArrowHelper(
            v.normalize(),
            original[i],
            0.06 + (0.1 * h) / peak,
            field === 10 ? 0x60ffba : 0xffbb58,
            0.03,
            0.018,
          ),
        )
    })
    const tags = labels
      ? original.slice(0, 150).map((_, i) => {
          const tag = document.createElement('small')
          tag.textContent = String(i)
          host.appendChild(tag)
          return tag
        })
      : []
    function move(indices: number[], g: T.BufferGeometry, f: number) {
      const a = g.getAttribute('position')
      indices.forEach((i, j) => {
        const p = original[i],
          v = def[i]
        a.setXYZ(j, p.x + v.x * f, p.y + v.y * f, p.z + v.z * f)
      })
      a.needsUpdate = true
      g.computeBoundingSphere()
    }
    function draw() {
      renderer.render(scene, camera)
      tags.forEach((tag, i) => {
        const v = new T.Vector3().fromBufferAttribute(p.getAttribute('position'), i).project(camera)
        tag.style.left = (v.x + 1) * 50 + '%'
        tag.style.top = (1 - v.y) * 50 + '%'
      })
    }
    function frame(time: number) {
      const f = animate ? Math.sin(time * 0.002) : 1
      move(verts, g, f)
      move(edges, e, f)
      move(pointIndices, p, f)
      draw()
    }
    const resize = new ResizeObserver(() => {
      const w = host.clientWidth,
        h = host.clientHeight
      if (!w || !h) return
      const a = w / h,
        s = radius * 1.32
      camera.left = -s * Math.max(a, 1)
      camera.right = -camera.left
      camera.top = s * Math.max(1 / a, 1)
      camera.bottom = -camera.top
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
      draw()
    })
    resize.observe(host)
    controls.addEventListener('change', draw)
    frame(0)
    if (animate) renderer.setAnimationLoop(frame)
    const ray = new T.Raycaster()
    ray.params.Points.threshold = 0.014
    ray.params.Line.threshold = 0.018
    const click = (ev: MouseEvent) => {
      const b = host.getBoundingClientRect()
      ray.setFromCamera(
        new T.Vector2(
          ((ev.clientX - b.left) / b.width) * 2 - 1,
          1 - ((ev.clientY - b.top) / b.height) * 2,
        ),
        camera,
      )
      const hit = ray.intersectObject(dots)[0],
        part = ray.intersectObject(body)[0]
      if (hit) pick({ node: true, index: hit.index! })
      else if (part)
        pick({ node: false, index: id[line ? Math.floor(part.index! / 2) : part.faceIndex!] })
    }
    host.addEventListener('click', click)
    return () => {
      host.removeEventListener('click', click)
      resize.disconnect()
      controls.dispose()
      renderer.setAnimationLoop(null)
      tags.forEach((t) => t.remove())
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      if (!outline.parent) {
        e.dispose()
        outline.material.dispose()
      }
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [m, r, scale, field, mode, wire, labels, animate, cut, opacity, pick])
  return (
    <>
      <div className="fTools">
        <button className={wire ? 'active' : ''} onClick={() => W(!wire)}>
          {t('Wire', '윤곽')}
        </button>
        <button className={labels ? 'active' : ''} onClick={() => L(!labels)}>
          {t('IDs', '번호')}
        </button>
        <button disabled={!r} className={animate ? 'active' : ''} onClick={() => A(!animate)}>
          {t('Animate', '애니메이션')}
        </button>
        <label>
          X{' '}
          <input
            type="range"
            min="0"
            max="1"
            step=".02"
            value={cut}
            onChange={(e) => C(+e.target.value)}
          />
        </label>
        <label>
          α{' '}
          <input
            type="range"
            min=".1"
            max="1"
            step=".1"
            value={opacity}
            onChange={(e) => O(+e.target.value)}
          />
        </label>
      </div>
      <div className="fScene" ref={ref} />
      {defined.length > 0 && (
        <div className="fTools">
          {fields[field]} · {fmt(lo)}{' '}
          <i
            style={{
              flex: 1,
              height: 7,
              background:
                lo === hi ? '#2dee83' : 'linear-gradient(90deg,#355bf0,cyan,#3f6,yellow,#ff3434)',
            }}
          />{' '}
          {fmt(hi)}
        </div>
      )}
    </>
  )
}
