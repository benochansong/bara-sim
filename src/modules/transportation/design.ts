import { blank, id, make, type Item, type V } from '../../core/project/model'
import {
  has,
  vehicles,
  roads,
  nodes,
  vehicle,
  roadway,
  station,
  request,
  parts,
  type Kind,
  type Car,
  type Road,
  type NodeConfig,
} from './catalog'
import type { Vehicle } from './fleet'
import type { Junction, Link } from './network'
const profiles = [
  [1100, 3.8, 1.7, 1.45, 2.4, 4, 350],
  [1500, 4.6, 1.85, 1.5, 2.7, 5, 450],
  [1980, 4.8, 2, 1.8, 2.9, 7, 620],
  [1300, 4.1, 1.78, 1.48, 2.5, 5, 410],
  [1350, 3.9, 1.7, 1.5, 2.5, 4, 350],
  [1820, 4.7, 1.9, 1.48, 2.85, 5, 490],
  [2200, 4.9, 2, 1.82, 3, 7, 600],
  [2150, 5.2, 2, 2.4, 3.2, 3, 1200],
  [2900, 5.8, 2, 2.5, 3.4, 3, 2000],
  [11800, 10, 2.45, 3.7, 6, 2, 15000],
  [6500, 7.6, 2.4, 3.3, 4.6, 2, 5500],
  [7200, 8, 2.42, 3.4, 5, 2, 5200],
  [10500, 11, 2.5, 3.2, 6.2, 60, 5200],
  [4700, 7, 2.2, 2.8, 4, 20, 1900],
  [12400, 11.5, 2.5, 3.3, 6.5, 55, 5000],
  [1840, 4.65, 1.9, 1.65, 2.8, 4, 450],
  [3500, 5.8, 2, 2.55, 3.5, 12, 1100],
  [1790, 4.35, 1.84, 1.74, 2.7, 4, 420],
  [1900, 4.3, 1.77, 2, 2.6, 1, 850],
  [150, 1.9, 0.7, 1.2, 1.2, 1, 125],
  [3600, 3, 1.35, 2.2, 1.8, 1, 2000],
  [2800, 4, 1.65, 1.6, 2.6, 2, 1400],
  [260, 1.6, 0.95, 0.85, 0.95, 1, 200],
]
export function part(type: (typeof parts)[number], position: V) {
  return { type, position, enabled: true }
}
export function car(k: (typeof vehicles)[number], pos: V = [0, 0, 0], patch: Partial<Car> = {}) {
  const i = vehicles.indexOf(k),
    [mass, length, width, height, base, seats, payload] = profiles[i],
    ev = k.startsWith('Electric') || i >= 15,
    bus = (i >= 12 && i <= 14) || i === 16,
    truck = (i >= 7 && i <= 11) || i === 18
  const c = vehicle.parse({
    mass,
    length,
    width,
    height,
    base,
    seats,
    payload,
    ev,
    driven: mass > 2400 ? 'RWD' : 'FWD',
    track: width * 0.86,
    radius: Math.min(0.51, width * 0.18),
    area: width * height * 0.83,
    cd: truck || bus ? 0.62 : 0.28,
    service: bus ? 'Bus' : truck ? 'Delivery' : i === 15 || i === 17 ? 'Taxi' : 'Private',
    force: mass * 4,
    brakeForce: mass * 8,
    maxSpeed: i > 18 ? 25 : bus || truck ? 100 : 160,
    capacity: bus ? 300 : truck ? 180 : 60,
    discharge: bus || truck ? 320 : 140,
    components: [
      part(ev ? 'Motor' : 'Engine', [base * 0.36, 0.57, 0]),
      part('Shaft', [0, 0.35, 0]),
      part('Differential', [-base / 2, 0.32, 0]),
      part('Controller', [0, 0.8, 0.24]),
      ...(ev ? [part('Battery', [0, 0.48, 0]), part('Inverter', [base * 0.36, 0.95, 0])] : []),
    ],
    ...patch,
  })
  return make(k, pos, {
    transit: { car: c },
    color: bus
      ? '#53b9ca'
      : truck
        ? '#4b91e7'
        : c.service === 'Taxi'
          ? '#ffae38'
          : ev
            ? '#27c1a2'
            : '#d9e5ef',
  }) as Vehicle
}
export function node(k: (typeof nodes)[number], position: V, options: Partial<NodeConfig> = {}) {
  return make(k, position, {
    transit: {
      node: station.parse({
        signal: k === 'Four-Way Intersection',
        power: k === 'AC Charging Station' ? 7 : 60,
        connector: k.startsWith('AC') ? 'AC' : 'DC',
        ...options,
      }),
    },
  }) as Junction
}
export function road(
  a: Junction,
  b: Junction,
  k: (typeof roads)[number] = 'Straight Road',
  patch: Partial<Road> = {},
) {
  return make(k, [0, 0, 0], {
    transit: {
      road: roadway.parse({
        from: a.id,
        to: b.id,
        lanes: k === 'Single Lane Road' ? 1 : k === 'Multi Lane Road' || k === 'Highway' ? 4 : 2,
        oneWay: k === 'One-Way Road',
        limit: k === 'Highway' ? 100 : 50,
        curve: k === 'Curved Road' ? 8 : 0,
        ...patch,
      }),
    },
  }) as Link
}
export function addItem(k: Kind, _objects: Item[], pos: V) {
  if (has(vehicles, k)) return [car(k as (typeof vehicles)[number], pos)]
  if (has(nodes, k)) return [node(k as (typeof nodes)[number], pos)]
  if (has(roads, k)) {
    const a = node('Road Junction', pos),
      b = node('Road Junction', [pos[0] + 55, pos[1], pos[2]])
    return [a, b, road(a, b, k as (typeof roads)[number])]
  }
  return [make(k, pos, { transit: {} })]
}
export const names = [
  'Basic Vehicle Physics',
  'Electric Vehicle Powertrain',
  'Vehicle Braking Experiment',
  'Urban Road Network',
  'Traffic Signal Intersection',
  'Highway Traffic Simulation',
  'Autonomous Vehicle Test Track',
  'Virtual LiDAR Test Environment',
  'Autonomous Parking System',
  'Robotaxi Fleet Operation',
  'Electric Vehicle Charging Depot',
  'Rural Mobility Network',
  'Public Transportation Network',
  'Autonomous Logistics Network',
  'Smart City Transportation',
  'Rural Tourism Mobility',
  'Electric Mobility Business Analysis',
]
export const korean = [
  '기본 차량 물리',
  '전기차 구동계',
  '제동거리 실험',
  '도시 도로망',
  '신호 교차로',
  '고속도로 교통',
  '가상 자율주행 시험로',
  '가상 라이다 시험',
  '자동주차',
  '무인택시 관제',
  '전기차 충전기지',
  '농어촌 이동망',
  '대중교통 노선',
  '자율 물류망',
  '스마트시티 교통',
  '농어촌 관광',
  '전기 모빌리티 사업',
]
export function example(i: number) {
  const p = blank(names[i]),
    m = p.mobility
  m.split = i >= 3
  const service = [9, 11, 12, 13, 14, 15, 16].includes(i),
    rural = i === 11 || i === 15,
    kind =
      i === 12
        ? 'Electric Bus'
        : i === 13
          ? 'Cargo Truck'
          : service
            ? 'Robotaxi'
            : i === 0
              ? 'Sedan'
              : 'Electric Sedan'
  const a = node(
    i === 10
      ? 'Fleet Charging Depot'
      : rural
        ? 'Village'
        : i === 12
          ? 'Bus Stop'
          : i === 13
            ? 'Logistics Center'
            : 'Road Junction',
    [-48, 0, 0],
  )
  const b = node(
    i === 4 || i === 14
      ? 'Four-Way Intersection'
      : i === 12
        ? 'Bus Stop'
        : service
          ? 'Pickup Point'
          : 'Road Junction',
    [0, 0, 0],
  )
  const c = node(
    i === 8
      ? 'Parking Area'
      : i === 11
        ? 'Hospital'
        : i === 15
          ? 'Tourist Attraction'
          : i === 12
            ? 'Bus Stop'
            : i === 13
              ? 'Delivery Destination'
              : service
                ? 'Drop-off Point'
                : 'Road Junction',
    [48, 0, 0],
  )
  const v = car(kind, [-48, 0, i < 3 ? 0 : 1.8], {
    mode: i < 3 ? 'Manual' : service ? 'Service' : i === 10 ? 'Charge' : i === 8 ? 'Park' : 'Route',
    origin: a.id,
    destination: i === 10 ? a.id : c.id,
    initial: i === 2 ? 72 : 0,
    brake: i === 2 ? 70 : 0,
    throttle: i < 2 ? 50 : 0,
    show: i === 7,
    target: i === 8 ? 12 : i === 5 ? 90 : 38,
    loop: i === 12 || i === 13,
    stops: i === 12 ? [b.id] : [],
    interval: 2,
    soc: i === 10 ? 49.95 : 80,
    goal: i === 10 ? 50 : 90,
  })
  if (i === 10) v.position = [-48, 0, -4]
  p.objects.push(
    v,
    a,
    b,
    c,
    road(a, b, i === 6 ? 'Curved Road' : i === 5 ? 'Highway' : 'Urban Road'),
    road(b, c, i === 5 ? 'Highway' : 'Straight Road', { curve: i === 6 ? -8 : 0 }),
  )
  if (i === 4 || i === 14 || i === 3) {
    const d = node('Residential Area', [0, 0, -48]),
      f = node('Mobility Hub', [0, 0, 48])
    p.objects.push(
      d,
      f,
      road(d, b),
      road(b, f),
      car('SUV', [-1.8, 0, -48], { origin: d.id, destination: f.id }),
    )
    if (i === 14) {
      const hub = node('Vertiport', [48, 0, 48])
      p.objects.push(
        hub,
        road(f, hub, 'Vertiport Access Road'),
        road(c, hub),
        car('City Bus', [48, 0, 1.8], { origin: c.id, destination: hub.id }),
      )
    }
  }
  if (i === 5)
    for (let j = 1; j < 5; j++)
      p.objects.push(
        car(j % 2 ? 'Sedan' : 'Light Truck', [-48 - j * 9, 0, 1.8], {
          origin: a.id,
          destination: c.id,
          depart: j * 3,
          target: 85,
        }),
      )
  if (i === 7)
    p.objects.push(
      ...addItem('Road Barrier', [], [-14, 0, 1.8]),
      ...addItem('Pedestrian', [], [-20, 0, -2]),
    )
  if (i === 10) {
    a.transit.node.power = 80
    for (let j = 1; j < 3; j++)
      p.objects.push(
        car('Electric SUV', [-48 + j * 6, 0, -4], {
          mode: 'Charge',
          origin: a.id,
          destination: a.id,
          soc: 49.95,
          goal: 50,
        }),
      )
  }
  if (service) {
    const call = (origin: string, destination: string, time: number) =>
      m.requests.push(
        request.parse({
          id: id(),
          origin,
          destination,
          time,
          people: i === 12 ? 6 : 1,
          kg: i === 13 ? 550 : 0,
          service: v.transit.car.service,
          passenger: 'P' + (m.requests.length + 1),
        }),
      )
    call(i === 12 || i === 13 ? a.id : b.id, c.id, 0)
    if (i === 12) call(b.id, c.id, 0)
    else if (i === 13) call(a.id, b.id, 1)
    else {
      call(c.id, a.id, 2)
      if (i === 9 || rural) {
        const v2 = car('Autonomous Taxi', [48, 0, -1.8], {
          mode: 'Service',
          origin: c.id,
          destination: a.id,
          depart: 1,
        })
        p.objects.push(v2)
      }
      a.transit.node.destination = c.id
      a.transit.node.demand = rural ? 25 : 60
    }
    if (rural) {
      const d = node('Traditional Market', [0, 0, 45]),
        f = node('Train Station', [48, 0, 45])
      p.objects.push(d, f, road(b, d, 'Rural Road'), road(d, f), road(f, c))
      call(d.id, c.id, 25)
    }
  }
  return p
}
