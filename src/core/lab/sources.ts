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
export const sources = z.object({ curve: curve.optional() })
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
