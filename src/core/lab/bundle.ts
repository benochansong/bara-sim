import { z } from 'zod'
import { type Study, type Values, type Result, ensure, inputsFor, run } from './model'
import { seriesHeader, header, curve, intervals, demoSeries, example, type Sources } from './sources'
const origin = z.enum(['example', 'import'])
const bundle = z.object({
  format: z.literal('bara.facility'),
  version: z.literal(1),
  step: z.union([z.literal(99), z.literal(100)]),
  units: z.record(z.string(), z.string()),
  inputs: z.record(z.string(), z.number()),
  seriesOrigin: origin,
  curveOrigin: origin,
  seriesHeader: z.literal(seriesHeader),
  curveHeader: z.literal(header),
  series: intervals,
  curve,
})
export function saveBundle(study: Study, values: Values, s: Sources, r: Result) {
  return JSON.stringify({
    format: 'bara.facility',
    version: 1,
    step: study.id,
    inputs: inputsFor(study, values),
    units: Object.fromEntries(study.fields.map(([key, , unit]) => [key, unit])),
    seriesOrigin: s.intervals ? 'import' : 'example',
    curveOrigin: s.curve ? 'import' : 'example',
    seriesHeader,
    curveHeader: header,
    series: s.intervals ?? demoSeries,
    curve: s.curve ?? example,
    outcome: {
      metrics: r.metrics,
      columns: r.columns,
      rows: r.rows,
      checks: r.checks,
      summary: r.summary,
    },
  })
}
export function readBundle(study: Study, raw: string) {
  ensure(raw.length <= 4000000, 'size')
  const f = bundle.parse(JSON.parse(raw))
  ensure(
    [f.units, f.inputs].every((o) => Object.keys(o).length === study.fields.length),
    'count',
  )
  for (const [key, , unit] of study.fields)
    ensure(f.units[key] === unit && Number.isFinite(f.inputs[key]), 'units')
  const data: Sources = {}
  if (f.seriesOrigin === 'import') data.intervals = f.series
  else ensure(JSON.stringify(f.series) === JSON.stringify(demoSeries), 'series')
  if (f.curveOrigin === 'import') data.curve = f.curve
  else ensure(JSON.stringify(f.curve) === JSON.stringify(example), 'curve')
  const inputs = inputsFor(study, f.inputs)
  run(study, inputs, data)
  return { inputs, data }
}
