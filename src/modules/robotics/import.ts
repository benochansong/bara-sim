import { Euler } from 'three'
import { joint, robot, types } from './catalog'
import { rad } from './kinematics'
import { create } from './examples'
import type { V } from '../../core/project/model'
export function urdf(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const links = Array.from(doc.querySelectorAll('robot > link')).map((l) => l.getAttribute('name'))
  const list = Array.from(doc.querySelectorAll('robot > joint')),
    child = (a: Element) => a.querySelector('child')?.getAttribute('link')
  let parent = links.find((l) => !list.some((j) => child(j) === l))
  if (
    doc.querySelector('parsererror,mimic') ||
    !parent ||
    !list.length ||
    list.length > 24 ||
    links.length !== list.length + 1
  )
    throw Error('Serial URDF only')
  const o = create('Custom arm')
  const joints = list.map(() => {
    const next = list.filter((j) => j.querySelector('parent')?.getAttribute('link') === parent)
    if (next.length !== 1) throw Error('Branch or cycle')
    const j = next[0],
      type = types.find((t) => t.toLowerCase() === j.getAttribute('type'))
    parent = child(j)
    if (!parent || !links.includes(parent) || !type) throw Error('Link / joint')
    const triple = (text: string) => text.trim().split(/\s+/).map(Number) as V
    const origin = j.querySelector('origin'),
      a = triple(origin?.getAttribute('rpy') ?? '0 0 0'),
      limit = j.querySelector('limit')
    const t = new Euler(...a, 'ZYX').reorder('XYZ'),
      factor = type === 'Prismatic' ? 1 : 1 / rad
    const min = Number(limit?.getAttribute('lower') ?? -6.283) * factor,
      max = Number(limit?.getAttribute('upper') ?? 6.283) * factor
    return joint.parse({
      type,
      name: j.getAttribute('name'),
      axis: triple(j.querySelector('axis')?.getAttribute('xyz') ?? '1 0 0'),
      offset: triple(origin?.getAttribute('xyz') ?? '0 0 0'),
      twist: [t.x / rad, t.y / rad, t.z / rad],
      link: [0, 0, 0],
      min,
      max,
      q: Math.max(min, Math.min(max, 0)),
      speed: Number(limit?.getAttribute('velocity') ?? 1) * factor,
    })
  })
  o.robot = robot.parse({ joints, program: 'HOME' })
  return o
}
