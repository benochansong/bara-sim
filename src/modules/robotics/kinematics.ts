import { Vector3 as Vec, Matrix4, Quaternion, Euler } from 'three'
import type { Robot, J } from './catalog'
import type { Item, V } from '../../core/project/model'
export const rad = Math.PI / 180,
  vec = (a: V) => new Vec(...a),
  rotation = (a: V) => new Quaternion().setFromEuler(new Euler(a[0] * rad, a[1] * rad, a[2] * rad)),
  matrix = (p: V, r: V) => new Matrix4().makeRotationFromQuaternion(rotation(r)).setPosition(...p)
export const base = (o: Item) => matrix(o.position, o.rotation).scale(vec(o.scale))
export const home = (r: Robot) => r.joints.map((j) => j.q)
export function limit(j: J, q: number) {
  return j.locked || j.type === 'Fixed' ? j.q : Math.max(j.min, Math.min(j.max, q))
}
export function transform(j: J, q: number) {
  const a = vec(j.axis).normalize(),
    m = matrix(j.offset, j.twist)
  return m.multiply(
    j.type === 'Prismatic'
      ? new Matrix4().makeTranslation(a.multiplyScalar(q))
      : new Matrix4().makeRotationAxis(a, q * rad),
  )
}
export function fk(r: Robot, q = home(r)) {
  const m = new Matrix4(),
    frames = r.joints.map((j, i) => {
      m.multiply(transform(j, limit(j, q[i] ?? j.q)))
      const frame = m.clone()
      m.multiply(new Matrix4().makeTranslation(...j.link))
      return frame
    })
  m.multiply(new Matrix4().makeTranslation(...r.tcp))
  return {
    frames,
    m,
    p: new Vec().setFromMatrixPosition(m),
    rot: new Quaternion().setFromRotationMatrix(m),
  }
}
function error(a: Quaternion, b: Quaternion) {
  const d = a.clone().multiply(b.clone().invert())
  return [d.x, d.y, d.z].map((v) => 2 * v * Math.sign(d.w || 1))
}
export function ik(r: Robot, p: Vec, seed = home(r), rot?: Quaternion, attempts = 3) {
  for (let trial = 0; trial < attempts; trial++) {
    const q = r.joints.map((j, i) =>
      limit(
        j,
        trial ? seed[i] + (trial === 1 ? 1 : -1) * (i % 2 ? -1 : 1) * (j.max - j.min) * 0.12 : seed[i],
      ),
    )
    for (let k = 0; k < 75; k++) {
      const f = fk(r, q),
        e = [...p.clone().sub(f.p).toArray(), ...(rot ? error(rot, f.rot) : [])]
      if (Math.hypot(...e) < 0.0002) return q
      const cols = r.joints.map((j, i) => {
        const a = vec(j.axis).normalize().transformDirection(f.frames[i]),
          linear = j.type === 'Prismatic',
          d = linear ? a : a.clone().cross(f.p.clone().sub(new Vec().setFromMatrixPosition(f.frames[i])))
        return [...d.toArray(), ...(rot ? (linear ? [0, 0, 0] : a.toArray()) : [])].map((v) =>
          j.locked || j.type === 'Fixed' ? 0 : v,
        )
      })
      const A = e.map((v, i) => [
        ...e.map((_, j) => cols.reduce((s, c) => s + c[i] * c[j], i === j ? 0.0004 : 0)),
        v,
      ])
      for (let i = 0; i < A.length; i++) {
        const piv = A[i][i]
        A[i] = A[i].map((v) => v / piv)
        for (let j = 0; j < A.length; j++)
          if (j !== i) {
            const a = A[j][i]
            A[j] = A[j].map((v, h) => v - a * A[i][h])
          }
      }
      let moved = 0
      cols.forEach((c, i) => {
        const j = r.joints[i],
          delta = c.reduce((s, v, h) => s + v * A[h][e.length], 0),
          next = limit(
            j,
            q[i] + Math.max(-0.25, Math.min(0.25, delta)) / (j.type === 'Prismatic' ? 1 : rad),
          )
        moved += Math.abs(next - q[i])
        q[i] = next
      })
      if (moved < 1e-8) break
    }
  }
  return undefined
}
export function cloud(r: Robot) {
  return Array.from(
    { length: 800 },
    (_, i) =>
      fk(
        r,
        r.joints.map(
          (j, k) => j.min + (j.max - j.min) * ((i * Math.sqrt([2, 3, 5, 7, 11, 13, 17][k % 7])) % 1),
        ),
      ).p,
  )
}
export function path(r: Robot, q: number[], end: number[], via?: number[], linear = false) {
  if (end.length !== q.length || (via && via.length !== q.length)) throw Error('Dimension')
  end = end.map((v, i) => limit(r.joints[i], v))
  const a = fk(r, q),
    b = fk(r, end),
    rows = [q]
  let center = a.p.clone(),
    normal = new Vec(),
    angle = 0
  if (via) {
    const u = fk(r, via).p.sub(a.p),
      v = b.p.clone().sub(a.p)
    normal.crossVectors(u, v)
    if (normal.lengthSq() < 1e-9) throw Error('Arc')
    center.add(
      v
        .clone()
        .cross(normal)
        .multiplyScalar(u.lengthSq())
        .add(normal.clone().cross(u).multiplyScalar(v.lengthSq()))
        .divideScalar(2 * normal.lengthSq()),
    )
    normal.normalize()
    const w = a.p.clone().sub(center),
      l = b.p.clone().sub(center)
    angle = Math.atan2(normal.dot(w.clone().cross(l)), w.dot(l))
    if (angle < 0) angle += 2 * Math.PI
  }
  const count =
    linear || via
      ? 48
      : Math.min(180, Math.max(16, ...q.map((v, i) => Math.ceil(Math.abs(v - end[i]) / 2))))
  for (let k = 1; k <= count; k++) {
    const t = k / count,
      p = via
        ? a.p
            .clone()
            .sub(center)
            .applyAxisAngle(normal, angle * t)
            .add(center)
        : a.p.clone().lerp(b.p, t)
    const next =
      linear || via
        ? ik(r, p, rows[k - 1], r.pose ? a.rot.clone().slerp(b.rot, t) : undefined, 1)
        : q.map((v, i) => v + (end[i] - v) * t)
    if (!next) throw Error('IK')
    rows.push(next)
  }
  let duration = 0.1
  for (let i = 1; i < rows.length; i++) {
    const d = fk(r, rows[i]).p.distanceTo(fk(r, rows[i - 1]).p) * count
    duration = Math.max(
      duration,
      (1.5 * d) / r.speed,
      Math.sqrt((6 * d) / r.acc),
      ...r.joints.map((j, h) => {
        const x = Math.abs(rows[i][h] - rows[i - 1][h]) * count
        return Math.max((1.5 * x) / j.speed, Math.sqrt((6 * x) / j.acc))
      }),
    )
  }
  return { rows, duration }
}
