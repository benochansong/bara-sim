import { part, connect, type Part } from './design'
import { fluidConfig, properties, type Kind, type Line, sensor } from './catalog'
import { id, type V } from '../../core/project/model'
export const labs = [
  ['Pipe diameter', '배관 직경'],
  ['Pump performance', '펌프 성능'],
  ['Valve opening', '밸브 개도율'],
  ['Tank balance', '저장 탱크'],
  ['Branch balance', '배관 분기'],
  ['Hydraulic cylinder', '유압 실린더'],
  ['Pneumatic cylinder', '공압 실린더'],
  ['Pressure loss', '배관 압력 손실'],
]
export const presets = [
  ['Industrial water circulation', '산업용 냉각수 순환'],
  ['Pump and storage tank', '펌프 및 저장 탱크'],
  ['Multi-branch network', '다중 분기 배관'],
  ['Hydraulic press', '유압 프레스'],
  ['Pneumatic automation', '공압 자동화'],
  ['Building water supply', '건물 급수'],
  ['Industrial cooling loop', '산업 냉각 회로'],
  ['Factory compressed air', '공장 압축공기'],
]
export function example(i: number) {
  const oil = [5, 11].includes(i),
    air = [6, 12, 15].includes(i)
  const fluid = fluidConfig.parse({ ...properties(air ? 1 : oil ? 2 : 0), lab: i })
  const objects: Part[] = []
  let selected: Part | undefined
  const d = air ? 0.014 : oil ? 0.024 : 0.1
  function node(k: Kind, x: number, y = 1, z = 0, options: Partial<Line> = {}) {
    const o = part(k, [x, y, z], { diameter: d, ...options })
    objects.push(o)
    return o
  }
  function link(a: Part, b: Part, path: Line['path'] = 'Straight') {
    const o = connect(a, b, path, air ? 'Pneumatic Hose' : oil ? 'Hydraulic Hose' : 'Straight Pipe')
    o.name = 'P' + String(objects.filter((x) => x.line.from).length + 1).padStart(2, '0')
    objects.push(o)
    return o
  }
  function chain(...a: Part[]) {
    for (let j = 1; j < a.length; j++) link(a[j - 1], a[j])
  }
  const source = (k: Kind = 'Source', p = 100) => node(k, -4, 1, 0, { pressure: p })
  const out = () => node('Outlet', 4)
  if (i === 0 || i === 7) {
    selected = link(i === 0 ? source('Flow Source') : source(), out())
    selected.line.length = 8
  } else if (i === 1 || i === 9) {
    const pump = node('Centrifugal Pump', -1.4),
      end = i === 9 ? node('Water Tank', 3) : out()
    chain(source('Reservoir', 0), pump, node('Flow Meter', 0.8, 1, 0, { k: 8 }), end)
    objects[0].equipment.initial = 1400
    selected = pump
  } else if (i === 2) {
    selected = node('Globe Valve', 0, 1, 0, { opening: 60 })
    chain(source(), selected, out())
  } else if (i === 3) {
    selected = node('Water Tank', 0, 0.25)
    selected.equipment.inlet = 25
    selected.equipment.outlet = 10
  } else if (i === 4 || i === 10) {
    const split = node(i === 4 ? 'Tee Joint' : 'Cross Joint', -1)
    selected = link(source(), split)
    for (const z of i === 4 ? [-1.5, 1.5] : [-2, 0, 2]) {
      const end = node('Outlet', 3, 1, z)
      end.name += ' ' + (z + 3)
      link(split, end, 'Multi-point').line.points = [[0, 1, z] as V]
      objects.at(-1)!.line.k = z + 3
    }
  } else if (oil || air) {
    const valve = node('Directional Control Valve', 0, 1, 0, { k: oil ? 500 : 100 })
    const cylinder = node(air ? 'Pneumatic Cylinder' : 'Hydraulic Cylinder', 1.7, 1, 0, {
      load: air ? 300 : 4000,
      bore: air ? 0.08 : 0.12,
      rod: 0.03,
      stroke: 1.2,
      k: air ? 250 : 800,
    })
    const inlet = source(air ? 'Source' : 'Hydraulic Reservoir', 0)
    const pump = node(air ? 'Air Compressor' : 'Hydraulic Pump', -2.6, 1, 0, {
      pressure: 500,
      head: 250,
      ratedFlow: air ? 8 : 2,
    })
    if (air) {
      const receiver = node('Air Receiver', -1.3, 1, 0, { pressure: 320, radius: 0.25, height: 1.2 })
      chain(inlet, pump, receiver, valve, cylinder, out())
    } else {
      chain(inlet, pump, valve, cylinder)
      link(cylinder, inlet, 'Multi-point').line.points = [
        [2, 0.3, 1.5],
        [-4, 0.3, 1.5],
      ]
    }
    if (i === 11) cylinder.line.load = 10000
    if (i === 15) {
      valve.kind = 'Pressure Regulator'
      valve.line.setpoint = 250
    }
    selected = cylinder
  } else if (i === 13) {
    const pump = node('Submersible Pump', -2, 0.5, 0, { head: 35 })
    chain(source('Reservoir', 0), pump, node('Elbow 90°', 1, 0.5))
    selected = link(objects[2], node('Outlet', 1, 6), 'Vertical')
  } else {
    const tank = node('Reservoir', -3, 0.6, -1),
      pump = node('Centrifugal Pump', 0, 0.6, -1),
      bend = node('Elbow 90°', 3, 0.6, -1),
      filter = node(i === 14 ? 'Heat Exchanger' : 'Filter', 2, 0.6, 1.8)
    chain(tank, pump, bend)
    link(bend, filter, 'Curved')
    link(filter, tank, 'Orthogonal')
    selected = pump
  }
  selected.line.sensors = [sensor.parse({ id: id(), name: 'S-01', type: i === 3 ? 'Level' : 'Flow' })]
  return { objects, fluid, selected }
}
