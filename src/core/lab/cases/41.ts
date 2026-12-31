import { type Study, grid, type Values, type Field } from '../model'
export const tankFields: Field[] = [
  ['litres', 'Tank volume|탱크 용량', 'L', 1500, 50, 100000],
  ['aspect', 'Height / diameter|높이 / 지름', '1', 2, 0.5, 5],
  ['insulate', 'Insulation|단열 두께', 'mm', 70, 0, 300],
  ['conduct', 'Conductivity|열전도율', 'W/mK', 0.035, 0.01, 2],
  ['film', 'Surface film|외부 대류', 'W/m²K', 8, 0.2, 200],
  ['room', 'Ambient|주변 온도', '°C', 15, 0, 45],
]
export const capacity = (p: Values) => (p.litres * 4180) / 3600000
export function tank(p: Values) {
  const r = Math.cbrt((0.001 * p.litres) / (2 * Math.PI * p.aspect)),
    h = 2 * p.aspect * r,
    t = p.insulate * 0.001
  const side = (2 * Math.PI * h) / (Math.log1p(t / r) / p.conduct + 1 / ((r + t) * p.film))
  const ends = (2 * Math.PI * r * r) / (t / p.conduct + 1 / p.film)
  return { r, h, side, ends, ua: side + ends }
}
export default {
  id: 41,
  name: 'Tank insulation|저장조 단열',
  note: 'Fixed water temperature · cylindrical side, flat ends. Negative loss means heat gain.|수온 고정 · 원통 측벽 및 평판 양단. 음수 손실은 외부에서 유입되는 열입니다.',
  fields: [...tankFields, ['water', 'Water temperature|수온', '°C', 60, 1, 98]],
  solve(p) {
    const d = tank(p),
      q = d.ua * (p.water - p.room)
    return {
      metrics: [
        ['Diameter|지름', 2 * d.r, 'm'],
        ['Height|높이', d.h, 'm'],
        ['UA', d.ua, 'W/K'],
        ['Daily loss|일 열손실', q * 0.024, 'kWh'],
      ],
      columns: [
        ['Insulation|단열 두께', 'mm'],
        ['Heat loss|열손실', 'W'],
        ['Side UA|측벽 UA', 'W/K'],
        ['Ends UA|양단 UA', 'W/K'],
        ['Total UA|전체 UA', 'W/K'],
      ],
      rows: grid(120, (u) => {
        const mm = u * Math.max(p.insulate * 1.5, 100),
          a = tank({ ...p, insulate: mm })
        return [mm, a.ua * (p.water - p.room), a.side, a.ends, a.ua]
      }),
    }
  },
} satisfies Study
