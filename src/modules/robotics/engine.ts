import { Vector3 as Vec, Box3, Ray } from 'three'
import type { Item, Project } from '../../core/project/model'
import type { Runtime } from '../../core/simulation/Runtime'
import { pose } from './view'
import { fk, base, home, path, rad, vec } from './kinematics'
import { VM, compile } from './program'
import { drive, route } from './navigation'
import { tools } from './catalog'
type Nodes = Runtime['nodes']
function state(o: Item) {
  const r = o.robot!
  let vm: VM,
    fault = ''
  try {
    vm = new VM(compile(r.program))
  } catch (e) {
    fault = (e as Error).message
    vm = new VM(compile('STOP'))
  }
  return {
    vm,
    fault,
    q: home(r),
    pos: vec(o.position),
    yaw: o.rotation[1] * rad,
    closed: r.closed,
    done: false,
    started: false,
    wait: 0,
    time: 0,
    idle: 0,
    elapsed: 0,
    plan: undefined as ReturnType<typeof path> | undefined,
    route: [] as Vec[],
    held: '',
    battery: r.battery,
    distance: 0,
    energy: 0,
    metrics: {} as Record<string, number>,
    sensor: 0,
    vision: [] as Item[],
    rays: [] as number[],
    points: [] as Vec[],
    paused: false,
    single: false,
    waiting: false,
    detected: false,
  }
}
type State = ReturnType<typeof state>
export function tcp(o: Item, s: State, q = s.q) {
  return o.robot!.mobile
    ? s.pos.clone().add(new Vec(0, 0.54, 0))
    : fk(o.robot!, q).p.applyMatrix4(base(o))
}
function links(o: Item, s: State, q = s.q) {
  if (o.robot!.mobile) return [tcp(o, s)]
  const m = base(o)
  return [
    ...fk(o.robot!, q).frames.map((f) => new Vec().setFromMatrixPosition(f).applyMatrix4(m)),
    tcp(o, s, q),
  ].filter((v, i, a) => !i || a[i - 1].distanceTo(v) > 0.00001)
}
export function collision(points: Vec[], boxes: Box3[], others: Vec[][] = []) {
  const history: Vec[][] = []
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[i + 1] ?? a,
      count = Math.min(100, Math.ceil(a.distanceTo(b) / 0.08)),
      row: Vec[] = []
    for (let j = 0; j <= count; j++) {
      const p = a.clone().lerp(b, j / (count || 1))
      row.push(p)
      if (
        boxes.some((x) => x.distanceToPoint(p) < 0.085) ||
        others.some((line) => line.some((v) => v.distanceTo(p) < 0.24)) ||
        history.slice(0, -2).some((line) => line.some((v) => v.distanceTo(p) < 0.09))
      )
        return p
    }
    history.push(row)
  }
}
export class RobotEngine {
  stepId = ''
  states = new Map<string, State>()
  cargo = new Map<string, Vec>()
  bus: Record<string, number> = Object.create(null)
  events: string[] = []
  step(p: Project, dt: number, rt?: Runtime) {
    const robots = p.objects
      .filter((o) => o.robot && (o.robot.mobile || o.robot.joints.length))
      .sort((a, b) => b.robot!.priority - a.robot!.priority)
    if (!robots.length) return
    const blocks = p.objects.filter(
        (o) =>
          [
            'Obstacle',
            'Restricted area',
            'Safety gate',
            'Light curtain',
            'Safety fence',
            'Workbench',
            'Storage rack',
            'Box',
            'Sphere',
            'Cylinder',
          ].includes(o.kind) && o.physics.collision,
      ),
      boxes = blocks.map((o) =>
        new Box3().setFromCenterAndSize(
          rt?.physics?.bodies.get(o.id)
            ? new Vec().copy(rt.physics.bodies.get(o.id)!.translation())
            : vec(o.position),
          vec(o.scale),
        ),
      )
    const loads = p.objects.filter((o) => o.kind === 'Workpiece'),
      position = (a: Item) => this.cargo.get(a.id) ?? vec(a.position)
    const input = rt?.electrical.plc.memory ?? {},
      reserved = new Set<string>()
    for (const o of robots) if (!this.states.has(o.id)) this.states.set(o.id, state(o))
    for (const o of robots) {
      const current = this.states.get(o.id)!
      if (current.done || current.fault) continue
      if (o.id === this.stepId) {
        current.single = true
        this.stepId = ''
      }
      const r = o.robot!,
        s = current,
        t = tcp(o, s),
        others = robots.filter((x) => x !== o).map((x) => links(x, this.states.get(x.id)!))
      const hit = (q: number[]) => {
        const pt = collision(links(o, s, q), boxes, others)
        if (pt)
          throw Error(
            'Collision ' +
              pt
                .toArray()
                .map((x) => x.toFixed(2))
                .join(','),
          )
      }
      s.sensor -= dt
      if (s.sensor <= 0) {
        s.sensor = r.period
        const origin = (r.mobile ? s.pos.clone().add(new Vec(0, 0.28, 0)) : t.clone()).add(vec(r.sensor))
        s.rays = Array.from({ length: 31 }, (_, i) => {
          const a = s.yaw + (i / 30 - 0.5) * r.fov * rad,
            ray = new Ray(origin, new Vec(Math.cos(a), 0, -Math.sin(a)))
          return Math.max(
            0,
            Math.min(
              r.range,
              ...boxes.map((b) => ray.intersectBox(b, new Vec())?.distanceTo(origin) ?? r.range),
            ) +
              (Math.random() - 0.5) * 2 * r.noise,
          )
        })
        s.vision = loads.filter((x) => {
          const d = position(x).clone().sub(origin)
          return (
            d.length() <= r.range &&
            (d.length() < r.reach || d.angleTo(new Vec(0, -1, 0)) <= (r.fov * rad) / 2)
          )
        })
        s.detected = !!s.vision.length
      }

      try {
        if (
          p.control.emergency ||
          rt?.electrical.stopLatch ||
          p.factory.emergency ||
          p.objects.some((x) => x.robot?.trip) ||
          (r.stop && input[r.stop])
        )
          throw Error('Interlock')
        if (s.paused) {
          if (r.resource) reserved.add(r.resource)
          continue
        }
        s.waiting = !!(
          (r.resource && reserved.has(r.resource)) ||
          (!s.started && r.start && !input[r.start])
        )
        if (s.waiting) {
          s.idle += dt
          if (s.idle > 300) throw Error('Resource / PLC timeout')
          continue
        }
        if (r.resource) reserved.add(r.resource)
        s.started = true
        s.time += dt
        const prev = s.q
        if (s.wait > 0) s.wait -= dt
        else if (s.plan) {
          const { rows, duration } = s.plan
          s.elapsed += dt
          const x = Math.min(s.elapsed / duration, 1),
            u = x * x * (3 - 2 * x) * (rows.length - 1),
            i = Math.min(Math.floor(u), rows.length - 2)
          const next = rows[i].map((v, j) => v + (rows[i + 1][j] - v) * (u - i))
          hit(next)
          s.q = next
          if (x === 1) s.plan = undefined
        } else if (s.route.length) {
          const d = s.route[0].clone().sub(s.pos),
            angle = Math.atan2(-d.z, d.x) - s.yaw,
            delta = Math.atan2(Math.sin(angle), Math.cos(angle)),
            w = Math.max(-2, Math.min(2, delta / dt)),
            v = Math.abs(delta) > 0.01 ? 0 : Math.min(r.speed, d.length() / dt)
          const l = (v - (w * r.track) / 2) / r.wheel,
            h = (v + (w * r.track) / 2) / r.wheel,
            m = drive(l, h, r.wheel, r.track)
          s.metrics['Left rad/s'] = l
          s.metrics['Right rad/s'] = h
          s.yaw += m.w * dt
          const next = s.pos
            .clone()
            .add(new Vec(Math.cos(s.yaw), 0, -Math.sin(s.yaw)).multiplyScalar(m.v * dt))
          if (
            boxes.some((b) => b.distanceToPoint(next) < 0.51) ||
            others.some((a) => a.some((v) => v.distanceTo(next) < 0.8))
          )
            throw Error('Blocked')
          s.pos = next
          if (next.distanceTo(s.route[0]) < 0.001) s.route.shift()
          const wh = ((25 + 60 * v + 8 * Math.abs(w)) * dt) / 3600
          s.energy += wh
          s.battery = Math.max(0, s.battery - (wh / r.wh) * 100)
          if (!s.battery) throw Error('Battery')
        } else {
          const [op, a, b] = s.vm.next(input, this.bus)
          const point = (key: string) => {
            if (key === 'HOME') return r.mobile ? o.position : home(r)
            const v = r.points.find((x) => x.name.toUpperCase() === key)?.q
            if (!v) throw Error('Point ' + key)
            return v
          }
          if (op === 'STOP') s.done = true
          if (op === 'WAIT') s.wait = +a
          if (op === 'HOME' || op.startsWith('MOVE')) {
            const q = point(op === 'HOME' ? 'HOME' : op === 'MOVEC' ? b : a)
            if (r.mobile) {
              if (q.length !== 3) throw Error('XYZ')
              s.route = route(s.pos, new Vec(q[0], s.pos.y, q[2]), boxes).slice(1)
            } else {
              const plan = path(r, s.q, q, op === 'MOVEC' ? point(a) : undefined, op === 'MOVEL')
              for (const row of plan.rows) hit(row)
              s.plan = plan
              s.elapsed = 0
            }
          }
          if (op === 'GRIP_OPEN') {
            s.closed = false
            s.held = ''
          }
          if (op === 'GRIP_CLOSE') {
            s.closed = true
            if (tools.indexOf(r.tool) < 4 && !s.held) {
              const obj = loads.find(
                (x) =>
                  position(x).distanceTo(t) <= r.reach &&
                  Math.max(...x.scale) <= 2 * r.reach &&
                  ![...this.states.values()].some((v) => v.held === x.id),
              )
              if (!obj) throw Error('Grip miss')
              if (obj.physics.mass > r.capacity) throw Error('Payload')
              s.held = obj.id
            }
          }
        }
        const now = tcp(o, s),
          load = loads.find((a) => a.id === s.held)?.physics.mass ?? 0
        if (s.held) this.cargo.set(s.held, now)
        s.distance += now.distanceTo(t)
        if (!s.points.length || s.points.at(-1)!.distanceTo(now) > 0.025) {
          s.points.push(now)
          if (s.points.length > 500) s.points.shift()
        }
        const f = fk(r, s.q),
          world = base(o)
        let power = 0
        r.joints.forEach((j, i) => {
          const k = 'J' + (i + 1),
            linear = j.type === 'Prismatic',
            v = (s.q[i] - prev[i]) / dt,
            omega = linear ? v : v * rad,
            a = (v - (s.metrics[k + ' v'] ?? 0)) / dt
          const frame = f.frames[i],
            origin = new Vec().setFromMatrixPosition(frame).applyMatrix4(world),
            axis = vec(j.axis).normalize().transformDirection(frame).transformDirection(world)
          const gravity = p.world.gravityOn ? vec(p.world.gravity) : new Vec()
          const force = (pos: Vec, m: number) =>
            axis.dot(
              linear
                ? gravity.clone().multiplyScalar(m)
                : pos.clone().sub(origin).cross(gravity).multiplyScalar(m),
            )
          let torque = force(now, load)
          for (let h = i; h < f.frames.length; h++)
            torque += force(
              vec(r.joints[h].link).multiplyScalar(0.5).applyMatrix4(f.frames[h]).applyMatrix4(world),
              r.joints[h].mass,
            )
          torque = j.damping * omega - torque
          power += Math.abs(torque * omega)
          Object.assign(s.metrics, {
            [k + (linear ? ' m' : ' °')]: s.q[i],
            [k + ' v']: v,
            [k + ' a']: a,
            [k + (linear ? ' N ≈' : ' Nm ≈')]: torque,
            [k + ' overload']: +(Math.abs(torque) > j.torque),
          })
        })
        s.energy += (power * dt) / 3600
        Object.assign(s.metrics, {
          'Power W ≈': power,
          'Payload kg': load,
          'TCP X': now.x,
          'TCP Y': now.y,
          'TCP Z': now.z,
          'LiDAR m': Math.min(...s.rays),
        })
        if (s.single && !s.plan && !s.route.length && s.wait <= 0) {
          s.paused = true
          s.single = false
        }
      } catch (e) {
        s.fault = (e as Error).message
        this.events.unshift(o.name + ' · ' + s.fault)
      }
    }
  }
  sample(id: string) {
    const s = this.states.get(id)
    return s
      ? {
          ...s.metrics,
          'Battery % ≈': s.battery,
          'Energy Wh ≈': s.energy,
          'Travel m': s.distance,
          'Cycle s': s.time,
          'Wait s': s.idle,
          'Utilization %': (100 * s.time) / (s.time + s.idle || 1),
          Complete: +s.done,
          Fault: +!!s.fault,
        }
      : {}
  }
  render(objects: Item[], nodes: Nodes) {
    for (const o of objects) {
      const n = nodes.get(o.id),
        s = this.states.get(o.id)
      if (!n) continue
      if (s && o.robot) {
        pose(n, o.robot, s.q, s.closed)
        if (o.robot.mobile) {
          n.position.copy(s.pos)
          n.rotation.y = s.yaw
        }
      }
      const v = this.cargo.get(o.id)
      if (v) n.position.copy(v)
    }
  }
  restore(objects: Item[], nodes: Nodes) {
    for (const o of objects) {
      const n = nodes.get(o.id)
      if (n && o.robot) {
        pose(n, o.robot, home(o.robot), o.robot.closed)
        n.position.fromArray(o.position)
        n.rotation.y = o.rotation[1] * rad
      }
    }
  }
}
