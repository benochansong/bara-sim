import { check } from '../numerical/scalar'
import { instrument, dynamics } from './model'
import type { Signal } from './signals'
export type Mapping = NonNullable<Signal['instrument']>
const timeScale = { s: 1, ms: 1e-3, µs: 1e-6 }
const acceleration = { 'm/s²': 1, g: 9.80665, mg: 0.00980665, 'mm/s²': 0.001 }

// Each physical line represents one sample. Reject partial or multi-line fields.
function split(line: string, separator: string) {
  const fields: string[] = []
  let value = '',
    quoted = false,
    closed = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch !== '"') value += ch
      else if (line[i + 1] === '"') {
        value += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (ch === separator) {
      fields.push(value.trim())
      value = ''
      closed = false
    } else if (ch === '"') {
      check(!value.trim() && !closed, 'HEADER')
      quoted = true
    } else {
      check(!closed || !ch.trim(), 'HEADER')
      value += ch
    }
  }
  check(!quoted, 'HEADER')
  return [...fields, value.trim()]
}
export function table(text: string) {
  check(text.length <= 4000000, 'LIMIT')
  const [head, ...lines] = text.trim().split(/\r?\n/)
  check(lines.length >= 16 && lines.length <= 16385, 'LIMIT')
  const separators = [',', ';', '\t'].filter((s) => {
    try {
      return split(head, s).length > 1
    } catch {
      return false
    }
  })
  check(separators.length === 1, 'HEADER')
  const separator = separators[0],
    columns = split(head, separator)
  check(
    columns.length <= 64 &&
      columns.every((c) => c.length > 0 && c.length <= 128) &&
      new Set(columns).size === columns.length,
    'HEADER',
  )
  const rows = lines.map((line) => {
    const row = split(line, separator)
    check(row.length === columns.length, 'SAMPLE')
    return row
  })
  return { columns, rows }
}
export type Table = ReturnType<typeof table>

export function convert(data: Table, input: Mapping): Signal {
  const m = instrument.parse(input),
    t = data.columns.indexOf(m.time),
    a = data.columns.indexOf(m.axis)
  check(t >= 0 && a >= 0, 'HEADER')
  const times: number[] = [],
    samples: number[] = []
  for (const row of data.rows) {
    check(
      [row[t], row[a]].every(
        (v) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) && Number.isFinite(+v),
      ),
      'SAMPLE',
    )
    times.push(+row[t] * timeScale[m.clock])
    samples.push((+row[a] - m.zero) * m.scale * acceleration[m.unit])
  }
  const start = times[0],
    dt = (times.at(-1)! - start) / (times.length - 1)
  check(dt > 0 && times.every((v, i) => i === 0 || Math.abs(v - times[i - 1] - dt) <= dt * 1e-5), 'RATE')
  return dynamics.parse({ signal: { record: { start, rate: 1 / dt, samples, instrument: m } } }).signal
    .record!
}

export const standard = (file: string): Mapping => ({
  file,
  time: 't_s',
  axis: 'a_m_s2',
  clock: 's',
  unit: 'm/s²',
  zero: 0,
  scale: 1,
})
export const readCSV = (text: string) => convert(table(text), standard(''))
export function exportSI(s: Signal) {
  return ['t_s,a_m_s2', ...s.samples.map((v, i) => s.start + i / s.rate + ',' + v)].join('\r\n')
}
