import { Vector3, Group, Object3D } from 'three'
import { box, mesh, rod, dark, amber } from '../../core/rendering/parts'
import { dispose } from '../../core/rendering/geometry'
import { type Item, make } from '../../core/project/model'
import { parts, gears, includes } from './catalog'
import { animatePart } from './models'
const pi = Math.PI
export const omega = (rpm: number) => (rpm * pi) / 30
export const pitch = (o: Item) => o.drive.module * o.drive.teeth
export function ratio(a: Item, b: Item) {
  if (includes(gears, a.kind) && includes(gears, b.kind))
    return (
      ((a.kind === 'Internal Gear' || b.kind === 'Internal Gear' ? 1 : -1) *
        (a.kind === 'Worm Gear' ? 1 : a.drive.teeth)) /
      b.drive.teeth
    )
  if (a.kind === 'Pulley' && b.kind === 'Pulley')
    return ((b.drive.cross ? -1 : 1) * a.drive.diameter) / b.drive.diameter
  return 1
}
export function calc(
  rpm: number,
  torque: number,
  d1: number,
  d2: number,
  z1: number,
  z2: number,
  inertia: number,
) {
  const w = omega(rpm)
  return {
    'Gear ratio': z2 / z1,
    'Output RPM': (rpm * z1) / z2,
    'ω rad/s': w,
    'Power W': w * torque,
    'Pulley RPM': (rpm * d1) / d2,
    'Belt m/s': (w * d1) / 2,
    'Rim m/s': (w * d2) / 2,
    'Rotation J': 0.5 * inertia * w * w,
  }
}
export function belt(a: Item, b: Item) {
  const r = a.drive.diameter / 2,
    s = (b.drive.diameter / 2) * (b.drive.cross ? -1 : 1),
    c = new Vector3(...a.position).distanceTo(new Vector3(...b.position))
  const theta = Math.asin(Math.max(-1, Math.min(1, (r - s) / Math.max(0.001, c))))
  return { theta, length: 2 * c * Math.cos(theta) + pi * (r + Math.abs(s)) + 2 * (r - s) * theta }
}
export function align(a: Item, b: Item, mode: string) {
  const [x, y, z] = a.position
  return mode === 'Parallel'
    ? { rotation: a.rotation }
    : mode === 'Distance'
      ? { position: [x + b.drive.length, y, z] as [number, number, number] }
      : mode === 'Mesh'
        ? {
            position: [
              x +
                (a.kind === 'Internal Gear' || b.kind === 'Internal Gear'
                  ? Math.abs(pitch(a) - pitch(b))
                  : pitch(a) + pitch(b)) /
                  2,
              y,
              z,
            ] as [number, number, number],
            rotation: [0, 0, 180 / b.drive.teeth] as [number, number, number],
          }
        : { position: [x, y, b.position[2]] as [number, number, number], rotation: a.rotation }
}
type State = { rpm: number; angle: number; torque: number }
export class Motion {
  state = new Map<string, State>()
  belts = new Map<string, Group>()
  step(objects: Item[], dt: number) {
    const index = new Map(objects.map((o) => [o.id, o])),
      seen = new Set<string>(),
      done = new Map<string, State>()
    const resolve = (o: Item): State => {
      const d = o.drive,
        last = this.state.get(o.id) ?? { rpm: 0, angle: 0, torque: 0 }
      if (done.has(o.id)) return done.get(o.id)!
      if (seen.has(o.id)) return { rpm: 0, angle: last.angle, torque: 0 }
      seen.add(o.id)
      const parent = index.get(d.driver),
        src = parent && resolve(parent),
        q = parent ? ratio(parent, o) : 1
      const setpoint =
        d.running &&
        (o.kind !== 'Industrial Motor' ||
          (o.equipment.enabled && !o.equipment.service && !o.equipment.fault))
          ? d.rpm * (d.reverse ? -1 : 1) * Math.min(1, 100 / Math.max(1, d.load))
          : 0
      const delta = (Math.abs(setpoint) > Math.abs(last.rpm) ? d.accel : d.decel) * dt
      const rpm = src
        ? d.running
          ? src.rpm * q
          : 0
        : last.rpm + Math.max(-delta, Math.min(delta, setpoint - last.rpm))
      const s = {
        rpm,
        angle: last.angle + omega(rpm) * dt,
        torque: src ? src.torque / Math.abs(q) : (d.torque * d.load) / 100,
      }
      done.set(o.id, s)
      return s
    }
    for (const o of objects)
      if (
        includes(parts, o.kind) ||
        String(o.kind) === 'Industrial Motor' ||
        o.kind === 'Electric Motor'
      )
        resolve(o)
    this.state = done
  }
  render(objects: Item[], nodes: Map<string, Object3D>) {
    for (const o of objects) {
      const s = this.state.get(o.id),
        n = nodes.get(o.id)
      if (!s || !n) continue
      animatePart(n, o, s.angle)
      if (o.kind !== 'Pulley') continue
      if (!o.drive.driver || !objects.some((x) => x.id === o.drive.driver)) {
        const b = this.belts.get(o.id)
        if (b) dispose(b)
        this.belts.delete(o.id)
        continue
      }
      const a = objects.find((x) => x.id === o.drive.driver)
      if (a?.kind !== 'Pulley') continue
      const key = JSON.stringify([
        a.position,
        o.position,
        a.drive.diameter,
        o.drive.diameter,
        o.drive.cross,
      ])
      let group = this.belts.get(o.id)
      if (!group || group.name !== key || !group.parent?.parent) {
        if (group) dispose(group)
        group = new Group()
        group.name = key
        this.belts.set(o.id, group)
        n.add(group)
        const start = new Vector3(...a.position).sub(new Vector3(...o.position)),
          dir = Math.atan2(-start.y, -start.x),
          { theta } = belt(a, o)
        for (const sign of [-1, 1]) {
          const angle = dir + sign * (pi / 2 - theta),
            v = new Vector3(Math.cos(angle), Math.sin(angle), 0)
          const p = start.clone().addScaledVector(v, a.drive.diameter / 2),
            q = v.clone().multiplyScalar(((o.drive.cross ? -1 : 1) * o.drive.diameter) / 2)
          const span = mesh(group, box(1, 0.055, 0.16), 0, 0, 0, dark)
          rod(span, p, q)
          const marker = mesh(group, box(0.08, 0.08, 0.17), 0, 0, 0, amber, 'stripe')
          marker.userData = { p, q, sign, accent: true }
        }
      }
      for (const m of group.children)
        if (m.name === 'stripe') {
          const { p, q, sign } = m.userData,
            u =
              (-sign * (this.state.get(a.id)?.angle ?? 0) * a.drive.diameter) /
              2 /
              Math.max(0.001, p.distanceTo(q))
          m.position.lerpVectors(p, q, u - Math.floor(u))
        }
    }
  }
  sample(o: Item) {
    const s = this.state.get(o.id)
    if (!s) return {}
    const d = o.drive
    return {
      RPM: s.rpm,
      'Torque Nm': s.torque,
      'Power W': s.torque * omega(s.rpm),
      'Angular rad/s': omega(s.rpm),
      'Load %': d.load,
      'Temperature °C ≈': 20 + (Math.abs(s.rpm) / d.rated) * d.load * 0.45,
      'Vibration mm/s ≈': Math.abs(s.rpm) * 0.001 * (1 + d.load / 100),
      'Direction ±': Math.sign(s.rpm),
    }
  }
  reset() {
    this.state.clear()
    this.belts.forEach(dispose)
    this.belts.clear()
  }
}
export function mechanicalLab(i: number) {
  const first = make(
    (['Spur Gear', 'Pulley', 'AC Motor', 'Slider Crank', 'Ball Bearing'] as const)[i],
    [-1, 1.5, 0],
  )
  const second = make((['Spur Gear', 'Pulley', 'Shaft', 'Shaft', 'Shaft'] as const)[i], [1.2, 1.5, 0], {
    color: '#ffa63f',
  })
  second.drive.driver = first.id
  if (!i) {
    second.drive.teeth = 40
    Object.assign(second, align(first, second, 'Mesh'))
    second.name = 'Gear 02'
  }
  if (i === 1) second.drive.diameter = 1.5
  if (i === 2) {
    second.position = [-1, 1.5, 2]
    first.drive.rpm = 180
    first.drive.load = 60
  }
  if (i === 3) {
    first.drive.path = true
    return [first]
  }
  if (i === 4) {
    first.drive.explode = true
    second.position = [-1, 1.5, 0]
  }
  return [first, second]
}
