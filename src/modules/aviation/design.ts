import { blank, id, make, type V, type Project, type Item } from '../../core/project/model'
import { airKinds, air, types, sites, parts, type Plane } from './catalog'
import { car, node, road } from '../transportation/design'
import { request } from '../transportation/catalog'
export const names = [
  'Basic Aircraft Flight Physics',
  'Fixed-Wing Aerodynamics',
  'Electric Aircraft Propulsion',
  'Multirotor Hovering',
  'Lift and Cruise eVTOL',
  'Tiltrotor Flight Concept',
  'Electric Aircraft Battery Analysis',
  'Regional Air Taxi Route',
  'Urban Vertiport Operations',
  'Rural Vertiport Network',
  'UAM Fleet Management',
  'Aircraft Charging Depot',
  'Coastal Tourism Mobility',
  'Island Air Transportation',
  'GOHEUNG FUTURE MOBILITY NETWORK',
  'UAM Business Analysis',
  'Robotaxi and UAM Integration',
  'Integrated Future Mobility Network',
]
export function create(k: (typeof airKinds)[number], pos: V, patch: Partial<Plane> = {}, parent = '') {
  const j = types.findIndex((x) => x === k),
    wing = j < 6,
    multi = j >= 6 && j <= 11
  return make(k, pos, {
    air: air.parse(
      j >= 0
        ? {
            plane: {
              architecture: wing
                ? 'Wing'
                : multi
                  ? 'Multi'
                  : j === 13 || j === 14
                    ? 'Tilt'
                    : 'Lift + Cruise',
              rotors: j === 8 ? 4 : j === 9 ? 6 : 8,
              mode: wing ? 'Hold' : 'Hover',
              ...patch,
            },
          }
        : sites.some((x) => x === k)
          ? { port: {} }
          : parts.some((x) => x === k)
            ? { parent, kg: 5 }
            : { zone: {} },
    ),
  })
}
export function ground(p: Project, a: Item, b: Item, c: Plane) {
  const x = b.position[0],
    u = node('Village', [-48, 0, 14]),
    v = node('Drop-off Point', [0, 0, 14]),
    r = node('Pickup Point', [x, 0, 14]),
    s = node('Hospital', [x + 48, 0, 14])
  for (const [l, h] of [
    [u, v],
    [r, s],
  ])
    p.objects.push(
      l,
      h,
      road(l, h),
      car('Robotaxi', [l.position[0], 0, 15.8], { mode: 'Service', origin: l.id, destination: h.id }),
    )
  const j = request.parse({
    id: id(),
    origin: u.id,
    destination: v.id,
    people: c.people,
    passenger: c.passenger,
    reserved: true,
    transfer: a.id,
  })
  p.mobility.requests.push(j)
  c.inbound = j.id
  c.outbound = r.id
}
export function example(i: number) {
  const p = blank(names[i]),
    x = i === 7 ? 5000 : i === 14 ? 1800 : i >= 12 ? 950 : 360,
    a = create(i === 9 || i === 14 ? 'Rural Vertiport' : 'Urban Vertiport', [0, 0, 0]),
    b = create(i === 12 ? 'Tourism Vertiport' : 'Regional Vertiport', [x, 0, 0])
  const count = [8, 9, 10, 11, 17].includes(i) ? 3 : 1
  if (i >= 4) p.objects.push(a, b)
  if (i === 11) a.air!.port!.pads = 3
  for (let j = 0; j < count; j++) {
    const o = create(
      types[i < 3 ? (i === 2 ? 1 : 0) : i === 3 ? 8 : i === 5 ? 13 : i < 7 ? 12 : 17],
      [0, i < 3 ? 25 : 0, j * 16],
      {
        mode: i < 3 ? 'Hold' : i === 3 ? 'Hover' : i === 11 ? 'Charge' : 'Route',
        origin: i >= 4 ? a.id : '',
        destination: i >= 4 ? b.id : '',
        heightM: i === 3 ? 10 : 25,
        passenger: 'P' + (j + 1),
        soc: i === 11 ? 99.7 : i === 6 ? 40 : 90,
        alpha: i === 1 ? 6 : 4,
        packKWh: i === 6 ? 90 : 120,
        departS: i === 10 ? j * 30 : 0,
      },
    )
    if ((i === 14 || i >= 16) && j === 0) ground(p, a, b, o.air!.plane!)
    p.objects.unshift(o)
  }
  if (i === 13 || i === 9 || i === 14 || i === 17) {
    const m = create('Flight Waypoint', [x / 2, 25, 120])
    p.objects.push(m, create('Virtual Air Corridor', [x / 2, 0, 120]))
    p.objects[0].air!.plane!.via = m.id
  }
  if (i === 15) p.sky.market.fleet = 5
  if (i === 12) p.sky.windMS = 4
  if (count > 1) p.sky.mode = 'Operations'
  return p
}
