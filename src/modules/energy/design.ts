import { blank, make, type Item, type V } from '../../core/project/model'
import { power, thermal, loads, storage, solar, type Kind, type Unit } from './catalog'
import { example as trips } from '../transportation/design'
import { example as flights } from '../aviation/design'
import { preset } from '../building/design'
import { factoryLab } from '../industrial/Factory'
function role(k: Kind): Unit['role'] {
  if (solar.slice(0, 3).some((x) => x === k)) return 'PV'
  if (k === 'Wind Turbine') return 'Wind'
  if (k === 'Hydroelectric Generator' || k === 'Water Turbine') return 'Hydro'
  if (k === 'Pumped Hydro Storage') return 'Pump'
  if (['Hydrogen Energy Conversion System', 'Hydrogen Storage Concept'].includes(k)) return 'Hydrogen'
  if (thermal.some((x) => x === k)) return 'Thermal'
  if (loads.some((x) => x === k)) return 'Load'
  if (
    storage.some((x) => x === k) &&
    !['Battery Management System', 'Power Conversion System'].includes(k)
  )
    return 'Battery'
  if (k === 'Transmission Line' || k === 'Distribution Line') return 'Tie'
  if (k === 'Grid Connection Point') return 'Utility'
  if (['Substation', 'Busbar'].includes(k)) return 'Bus'
  return 'Concept'
}
export function unit(k: Kind, pos: V, bus = '', patch: Partial<Unit> = {}) {
  const r = role(k)
  return make(k, pos, {
    power: power.parse({
      role: r,
      bus,
      count: k === 'Photovoltaic Panel' ? 1 : 250,
      tracking: k === 'Solar Tracker' ? 'Dual' : 'Fixed',
      eff: r === 'Thermal' ? 0.38 : r === 'Hydro' ? 0.8 : 0.96,
      dischargeEff: r === 'Hydrogen' ? 0.5 : 0.94,
      priority: k === 'Data Center' ? 'Critical' : 'Essential',
      ...patch,
    }),
  })
}
export const names = [
  'Basic Solar Power System',
  'Rooftop Solar Installation',
  '100kW Solar Farm',
  '1MW Solar Farm',
  'Solar Tracking System',
  'Wind Turbine Power System',
  'Hybrid Solar and Wind Farm',
  'Hydroelectric Power System',
  'Pumped Hydro Energy Storage',
  'Hydrogen Energy Conversion',
  'Battery Energy Storage System',
  'Residential Microgrid',
  'Industrial Smart Grid',
  'Data Center Renewable Energy',
  'EV Charging Energy Network',
  'Robotaxi Charging Microgrid',
  'UAM Vertiport Energy System',
  'Regional Renewable Energy Business',
  'Goheung Green Energy Network',
  'Integrated Future Energy City',
]
export function example(i: number) {
  const p = blank(names[i]),
    bus = unit('Busbar', [0, 0, 0]),
    nodes: Item[] = [bus]
  function add(k: Kind, pos: V, patch: Partial<Unit> = {}) {
    const a = unit(k, pos, bus.id, patch)
    nodes.push(a)
    return a
  }
  const pv = i !== 5 && i !== 7,
    wind = [5, 6, 11, 17, 18, 19].includes(i)
  if (pv)
    add(
      i === 4 ? 'Solar Tracker' : i === 0 ? 'Photovoltaic Panel' : 'Solar Array',
      [-12, i === 1 ? 5 : 0, -9],
      {
        count: i === 3 ? 2500 : i === 0 ? 1 : i === 1 ? 24 : 250,
        ratedKW: i === 3 ? 1000 : 100,
        siteM2: i === 3 ? 15000 : 2000,
      },
    )
  if (i === 1) add('Commercial Building', [-10, 0, -6], { baseKW: 2 })
  if (wind) add('Wind Turbine', [-16, 0, -23], { hubM: 15, diameterM: 15 })
  if (i === 7) add('Hydroelectric Generator', [-10, 0, -5])
  if (i >= 8)
    add(
      i === 8 ? 'Pumped Hydro Storage' : i === 9 ? 'Hydrogen Energy Conversion System' : 'ESS Container',
      [-9, 0, 10],
      { soc: 35 },
    )
  if (i === 11) p.grid.policy = 'Islanded'
  if (i === 12) {
    p.objects.push(...factoryLab(1))
    add('Industrial Factory', [10, 0, 9], { source: 'Factory' })
  }
  if (i === 13 || i >= 18) {
    const b = preset(9)
    p.climate = b.climate
    for (const o of b.objects) o.position[2] -= 23
    p.objects.push(...b.objects)
    add('Data Center', [11, 0, -9], { source: 'Building' })
  }
  if (i === 14 || i === 15 || i >= 18) {
    const t = trips(10)
    p.mobility = t.mobility
    for (const o of t.objects) if (o.transit?.car) o.transit.car.soc = i === 15 ? 10 : 35
    for (const o of t.objects) o.position[2] += 24
    p.objects.push(...t.objects)
    add('EV Charging Station', [11, 0, 6], { source: 'EV' })
  }
  if (i === 16 || i >= 18) {
    const a = flights(i === 19 ? 4 : 11)
    p.sky = a.sky
    for (const o of a.objects) {
      o.position[0] += 32
      o.position[2] -= 15
    }
    p.objects.push(...a.objects)
    add('UAM Vertiport', [12, 0, 14], { source: 'Aviation' })
  }
  if (i >= 18) add('Agricultural Facility', [18, 0, 0], { priority: 'Flexible' })
  if (i !== 1)
    add('Residential Building', [8, 0, -3], {
      baseKW: i === 0 ? 0.15 : i >= 8 && i <= 10 ? 10 : 35,
      branch: 'Transformer',
      turns: 60,
      lengthKm: 2,
    })
  add('Grid Connection Point', [0, 0, -10])
  if (i === 12 || i === 19) {
    const sub = add('Substation', [18, 0, 8])
    add('Transmission Line', [9, 0, 4], { to: sub.id })
    for (const o of nodes) if (o.power?.role === 'Load') o.power.bus = sub.id
  }
  p.objects.unshift(...nodes)
  if (i >= 12 && i !== 17) p.grid.speed = 1
  return p
}
