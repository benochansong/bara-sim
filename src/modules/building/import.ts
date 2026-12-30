import { LoadingManager, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { component } from './design'
import { building, climate } from './catalog'
export function weatherCSV(text: string) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.split(',').map((v) => v.trim()))
  if (
    rows[0].join(',') !== 'hour,C,RH,W/m2' ||
    rows.length < 2 ||
    rows.some((row) => row.length !== 4 || row.includes(''))
  )
    throw Error('hour,C,RH,W/m2')
  return climate.shape.weather.parse(rows.slice(1).map((a) => a.map(Number))).sort((a, b) => a[0] - b[0])
}
export async function cad(data: ArrayBuffer, unit: number) {
  const manager = new LoadingManager()
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/.test(url)) throw Error('Embedded GLTF / GLB only')
    return url
  })
  const { scene } = await new GLTFLoader(manager).parseAsync(data, '')
  const vertices: number[] = [],
    v = new Vector3()
  scene.updateMatrixWorld(true)
  scene.traverse((m) => {
    if (!(m instanceof Mesh)) return
    const g = m.geometry,
      a = g.getAttribute('position'),
      n = g.index?.count ?? a.count
    if (vertices.length + n * 3 > 900000) throw Error('100k triangles')
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(a, g.index?.getX(i) ?? i)
        .applyMatrix4(m.matrixWorld)
        .multiplyScalar(unit)
      vertices.push(v.x, v.y, v.z)
    }
    g.dispose()
    for (const mat of [m.material].flat()) {
      mat.map?.dispose()
      mat.dispose()
    }
  })
  if (vertices.length < 9) throw Error('Mesh')
  const obj = component('CAD Model')
  obj.building = building.parse({ vertices })
  obj.scale = [1, 1, 1]
  return obj
}
