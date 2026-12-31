import { z } from 'zod'
import { sources, type Sources } from './sources'

const inputs = z.record(z.string().regex(/^[a-z][a-zA-Z0-9]{0,40}$/), z.number())
export const lab = z.object({
  version: z.literal(1).default(1),
  id: z.int().min(31).default(31),
  values: inputs.default({}),
  sources: sources.optional(),
  pin: z.object({ id: z.int(), values: inputs, sources: sources.optional() }).optional(),
})
export type Field = [key: string, label: string, unit: string, value: number, min: number, max: number]
export type Values = Record<string, number>
export type Audit = {
  ledger: [string, string, number, number][]
  checks: [string, string, number][]
  flags: number[]
  source: string
}
export type ReportTable = { title: string; headers: string[]; rows: (string | number)[][] }
export type Result = {
  tables?: ReportTable[]
  checks?: ReturnType<typeof import('./cases/98').assess>['checks']
  scene?: import('./cases/91').SceneFrame[]
  summary?: { columns: [string, string][]; rows: number[][] }
  audit?: Audit
  bus?: import('./cases/64').Bus[]
  transfer?: { id: number; values: Values; label: string }
  pair?: [number, number]
  review?: ReturnType<typeof import('./cases/49').ensemble>
  metrics: [string, number, string][]
  columns: [string, string][]
  rows: number[][]
}
export type Study = {
  id: number
  name: string
  note: string
  fields: Field[]
  solve: (p: Values, data: Sources) => Result
}
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message)
}
export const bi = (label: string, ko: boolean) => label.split('|')[ko ? 1 : 0] ?? label
export function inputsFor(study: Study, values: Values) {
  const p: Values = {}
  for (const [key, , , def, min, max] of study.fields) {
    const v = values[key] ?? def
    ensure(Number.isFinite(v) && v >= min && v <= max, 'Check input range|입력 범위를 확인하세요')
    p[key] = v
  }
  return p
}
export function run(study: Study, values: Values, data: Sources = {}) {
  const r = study.solve(inputsFor(study, values), data)
  ensure(
    r.rows.length >= 2 &&
      r.rows.every((row) => row.length === r.columns.length && row.every(Number.isFinite)) &&
      r.metrics.every((m) => Number.isFinite(m[1])),
    'Invalid numerical result|계산 범위를 확인하세요',
  )
  return r
}
export function csv(r: Result) {
  return [
    r.columns.map(([label, unit]) => '"' + bi(label, false) + ' (' + unit + ')"').join(','),
    ...r.rows.map((row) => row.join(',')),
  ].join('\r\n')
}
export const grid = (n: number, f: (u: number, i: number) => number[]) =>
  Array.from({ length: n + 1 }, (_, i) => f(i / n, i))
