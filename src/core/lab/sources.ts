import { z } from 'zod'

const point = z.tuple([
  z.number().positive().max(10000),
  z.number().positive().max(5000),
  z.number().positive().max(100),
])
export const curve = z
  .array(point)
  .min(3)
  .max(500)
  .refine((rows) => rows.every(([q, h], i) => !i || (q > rows[i - 1][0] && h <= rows[i - 1][1])))
export type Curve = z.infer<typeof curve>
export const example: Curve = [
  [3, 40, 35],
  [7, 37, 59],
  [12, 31, 76],
  [16, 23, 82],
  [20, 12, 68],
  [24, 3, 47],
]
const kw = z.number().min(0).max(100000)
export const meter = z
  .array(z.tuple([z.number(), kw, kw]))
  .length(24)
  .refine((rows) => rows.every(([end], i) => end === i + 1))
export type Meter = z.infer<typeof meter>
export const meterHeader = 'hour_end,load_kW,pv_kW'
export const readMeter = (raw: string) => meter.parse(numericCSV(raw, meterHeader))
// Frozen synthetic record, independent of subsequent parameter changes.
export const demoMeter: Meter = [
  [1, 16.2, 0],
  [2, 12.6, 0],
  [3, 12.3, 0],
  [4, 16.7, 0],
  [5, 16.9, 0],
  [6, 16.8, 0],
  [7, 14, 6.4],
  [8, 14, 18],
  [9, 26.5, 28],
  [10, 30.1, 37],
  [11, 28.7, 39],
  [12, 29.8, 42],
  [13, 29.2, 31],
  [14, 29.4, 36],
  [15, 29.6, 36],
  [16, 29.7, 28],
  [17, 27, 18],
  [18, 29.5, 7],
  [19, 17.6, 0],
  [20, 22.1, 0],
  [21, 14, 0],
  [22, 17.7, 0],
  [23, 16.5, 0],
  [24, 17, 0],
]
export const sources = z.object({ curve: curve.optional(), meter: meter.optional() })
export type Sources = z.infer<typeof sources>
export const header = 'flow_Lps,head_m,efficiency_pct'
export function numericCSV(raw: string, heading: string) {
  const [first, ...lines] = raw.trim().split(/\r?\n/)
  if (first !== heading || lines.length > 500) throw Error()
  return lines.map((line) =>
    line.split(',').map((v) => {
      if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(v.trim())) throw Error()
      return Number(v)
    }),
  )
}
export function readCurve(raw: string) {
  return curve.parse(numericCSV(raw, header))
}
