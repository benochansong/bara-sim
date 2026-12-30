import { make, physics, type Item, type V } from '../project/model'
export function experiment(i: number) {
  const obj = (k: Item['kind'], pos: V, p: Partial<Item['physics']>, name: string) =>
    make(k, pos, { physics: physics.parse(p), name })
  if (i === 0) return [obj('Sphere', [0, 5, 0], {}, 'Drop')]
  if (i === 2)
    return [
      obj('Box', [-1.5, 2.55, 0], { friction: 0.12 }, 'Slide'),
      {
        ...obj('Box', [0, 1, 0], { body: 'Static', friction: 0.1 }, 'Ramp'),
        rotation: [0, 0, -20] as V,
        scale: [6, 0.2, 2] as V,
        color: '#8e99ac',
      },
    ]
  if (i === 4) {
    const base = obj('Box', [0, 1, 0], { body: 'Static' }, 'Anchor')
    base.visible = false
    return [
      obj('Box', [0, 1, 0], { joint: 'Revolute', target: base.id, torque: [0, 0, 5] }, 'Rotor'),
      base,
    ]
  }
  return [-1, 1].map((s, j) =>
    obj(
      'Sphere',
      [2 * s, 1, 0],
      {
        mass: i === 1 ? j + 1 : 1,
        velocity: [-s * 2, 0, 0],
        bounce: i === 3 ? 1 : 0.3,
        gravityScale: 0,
      },
      'Ball ' + (j + 1),
    ),
  )
}
