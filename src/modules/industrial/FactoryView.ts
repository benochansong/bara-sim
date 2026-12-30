import * as T from 'three'
import { dispose } from '../../core/rendering/geometry'
import { box, cyl, mesh, rod } from '../../core/rendering/parts'
import { display } from './models'
import type { Factory } from './Factory'
import type { Item } from '../../core/project/model'
export class FactoryView {
  root = new T.Group()
  pipes = new T.Group()
  batches = new Map<string, T.InstancedMesh>()
  last?: Item[]
  constructor(scene: T.Scene) {
    scene.add(this.root)
    this.root.add(this.pipes)
  }
  render(f: Factory, nodes: Map<string, T.Object3D>) {
    if (!f.index.size && !this.last) return
    if (f.previous !== this.last) {
      this.last = f.previous
      for (const c of [...this.pipes.children]) dispose(c)
      for (const o of f.index.values())
        if (o.kind === 'Industrial Pump')
          for (const id of [o.equipment.source, o.equipment.destination]) {
            const b = f.index.get(id)
            if (!b) continue
            const line = mesh(this.pipes, box(1, 0.11, 0.11), 0, 0, 0, '#53b9f5')
            rod(
              line,
              new T.Vector3(...o.position).add(new T.Vector3(0, 0.5, 0)),
              new T.Vector3(...b.position).add(new T.Vector3(0, 0.5, 0)),
            )
          }
    }
    for (const [id, s] of f.machines) {
      const n = nodes.get(id)
      if (n) {
        display(n, f.index.get(id)!, s.distance, s.angle, s.volume, s.active, s.fault, s.detected)
        n.updateMatrixWorld()
      }
    }
    this.batches.forEach((b) => (b.count = 0))
    const mat = new T.Matrix4()
    for (const p of f.items) {
      const node = nodes.get(p.node)
      if (!node?.visible) continue
      let batch = this.batches.get(p.type)
      if (!batch) {
        batch = new T.InstancedMesh(
          p.type === 'Cylinder' ? cyl(0.5, 1) : box(1, 1, 1),
          new T.MeshStandardMaterial({
            color:
              (
                {
                  'Metal Part': '#cbd6db',
                  'Plastic Part': '#fd5466',
                  'Raw Material': '#ad8061',
                  'Finished Product': '#44dfae',
                  Cylinder: '#b385ef',
                } as Record<string, string>
              )[p.type] ?? '#ffb535',
          }),
          1000,
        )
        batch.count = 0
        batch.frustumCulled = false
        batch.castShadow = true
        this.root.add(batch)
        this.batches.set(p.type, batch)
      }
      mat.makeScale(p.size, p.size, p.size).setPosition(p.position).premultiply(node.matrixWorld)
      batch.setMatrixAt(batch.count++, mat)
    }
    this.batches.forEach((b) => (b.instanceMatrix.needsUpdate = true))
  }
  clear() {
    this.last = undefined
    this.batches.forEach((b) => b.dispose())
    this.batches.clear()
    for (const child of [...this.root.children]) if (child !== this.pipes) dispose(child)
    for (const c of [...this.pipes.children]) dispose(c)
  }
  destroy() {
    this.clear()
    this.root.removeFromParent()
  }
}
