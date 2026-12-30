import { z } from 'zod'
import { node, road } from './design'
import type { Item } from '../../core/project/model'
const coordinate = z.array(z.number()).min(2).max(3),
  line = z.array(coordinate).min(2).max(2000)
const data = z.object({
  type: z.literal('FeatureCollection'),
  features: z
    .array(
      z.object({
        geometry: z.object({ type: z.literal('LineString'), coordinates: line }),
        properties: z
          .object({
            lanes: z.number().int().min(1).max(8).optional(),
            limit: z.number().positive().max(400).optional(),
            oneway: z.boolean().optional(),
          })
          .nullish(),
      }),
    )
    .min(1)
    .max(2000),
})
export function geo(text: string, csv = false) {
  const rows = csv ? text.trim().split(/\r?\n/) : []
  if (csv && rows.shift() !== 'lon,lat') throw Error('lon,lat')
  const parsed = data.parse(
    csv
      ? {
          type: 'FeatureCollection',
          features: [
            {
              geometry: {
                type: 'LineString',
                coordinates: rows.map((a) => a.split(',').map((s) => (s.trim() ? Number(s) : NaN))),
              },
            },
          ],
        }
      : JSON.parse(text),
  )
  const [lon, lat] = parsed.features[0].geometry.coordinates[0],
    objects: Item[] = [],
    nodes = new Map<string, ReturnType<typeof node>>()
  for (const f of parsed.features) {
    let prev: ReturnType<typeof node> | undefined
    for (const [x, y, h] of f.geometry.coordinates) {
      if (
        Math.abs(x) > 180 ||
        Math.abs(y) > 85 ||
        Math.abs(y - lat) > 0.5 ||
        Math.abs(x - lon) > 0.5 ||
        Math.abs(h ?? 0) > 1e4 ||
        objects.length >= 3999
      )
        throw Error('Local map only')
      const k = [x, y, h ?? 0].join()
      let a = nodes.get(k)
      if (!a) {
        a = node('Road Junction', [
          (x - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
          h ?? 0,
          (lat - y) * 111320,
        ])
        nodes.set(k, a)
        objects.push(a)
      }
      if (prev && prev !== a)
        objects.push(
          road(prev, a, 'Urban Road', {
            lanes: f.properties?.lanes,
            limit: f.properties?.limit,
            oneWay: f.properties?.oneway,
          }),
        )
      prev = a
    }
  }
  return { objects, origin: [lon, lat] as [number, number] }
}
