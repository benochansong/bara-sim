import type { Control, Rung } from './catalog'
export type Memory = Record<string, number>
export const address = /^(?:[IQM]\d{1,3}\.[0-7]|(?:AI|AQ|[TCD])\d{1,3})$/
export const input = /^(?:I\d{1,3}\.[0-7]|AI\d{1,3})$/
export const writable = /^(?:[QM]\d{1,3}\.[0-7]|(?:AQ|[TCD])\d{1,3})$/
function value(key: string, m: Memory) {
  if (/^-?\d+(\.\d+)?$/.test(key)) return Number(key)
  if (!address.test(key)) throw Error('Address · ' + key)
  return m[key] ?? 0
}
function compare(a: number, b: number, op: string) {
  switch (op) {
    case '>':
      return a > b
    case '<':
      return a < b
    case '>=':
      return a >= b
    case '<=':
      return a <= b
    case '!=':
      return a !== b
    case '=':
    case '==':
      return a === b
    default:
      throw Error('Comparator')
  }
}
export function condition(expr: string, m: Memory) {
  if (!expr.trim()) return true
  return expr
    .split('|')
    .map((row) =>
      row
        .split('&')
        .map((text) => {
          const match = /^(!?)([A-Z0-9.]+)(?:(>=|<=|==|!=|>|<|=)(-?[A-Z0-9.]+))?$/.exec(
            text.replaceAll(' ', ''),
          )
          if (!match) throw Error('Syntax · ' + text)
          const [, neg, a, op, b] = match,
            v = value(a, m)
          const state = op ? compare(v, value(b, m), op) : !!v
          return neg ? !state : state
        })
        .every(Boolean),
    )
    .some(Boolean)
}
function ordered(program: Rung[]) {
  const blocks = program.filter((x) => x.block),
    used = new Set<string>(),
    busy = new Set<string>(),
    out = program.filter((x) => !x.block)
  if (new Set(blocks.map((x) => x.dest)).size !== blocks.length) throw Error('Duplicate block')
  function visit(x: Rung) {
    if (busy.has(x.id)) throw Error('Block cycle')
    if (used.has(x.id)) return
    busy.add(x.id)
    const args = (x.args + ' ' + x.when).split(/[ ,&|!<>=]+/)
    for (const other of blocks) if (args.includes(other.dest)) visit(other)
    busy.delete(x.id)
    used.add(x.id)
    out.push(x)
  }
  blocks.forEach(visit)
  return out
}
type State = { prev: boolean; t: number; count: number; done: boolean }
export class PLC {
  memory: Memory = {}
  states = new Map<string, State>()
  paths = new Map<string, boolean>()
  scans = 0
  ms = 0
  elapsed = 0
  integral = 0
  lastError?: number
  derivative = 0
  program?: Rung[]
  rows: Rung[] = []
  scan(c: Control, ins: Memory, dt = c.period) {
    const start = performance.now(),
      m = { ...this.memory, ...ins }
    if (c.program !== this.program) {
      this.rows = ordered(c.program)
      this.program = c.program
      this.states.clear()
      this.paths.clear()
    }
    for (const r of this.rows) {
      const { op, dest } = r
      if (!writable.test(dest)) throw Error('Output · ' + dest)
      const ok = condition(r.when, m),
        tokens = r.args.trim() ? r.args.trim().split(/[ ,]+/) : []
      const args = tokens.map((x) => (/^[><=!]+$/.test(x) ? 0 : value(x, m)))
      const [a = 0, b = 0, d = 0] = args
      const s = this.states.get(r.id) ?? { prev: false, t: 0, count: op === 'CTD' ? a : 0, done: false }
      const rising = ok && !s.prev
      let result = m[dest] ?? 0
      this.paths.set(r.id, ok)
      if (
        ['TON', 'TOF', 'TP', 'CTU', 'CTD', 'COUNTER', 'TIMER'].includes(op) &&
        (!tokens.length || a < 0)
      )
        throw Error('Preset · ' + dest)
      switch (op) {
        case 'OUT':
          result = +ok
          break
        case 'SET':
          if (ok) result = 1
          break
        case 'RESET':
          if (ok) {
            result = 0
            for (const row of this.rows) if (row.dest === dest) this.states.delete(row.id)
          }
          break
        case 'TON':
        case 'TIMER':
          s.t = ok ? s.t + dt : 0
          result = +(ok && s.t + 1e-10 >= a)
          break
        case 'TOF':
          s.t = ok ? 0 : s.t + dt
          result = +(ok || (s.done && s.t < a))
          break
        case 'TP':
          if (rising && !s.done) s.t = a
          result = +(s.t > 1e-10)
          s.t = Math.max(0, s.t - dt)
          break
        case 'CTU':
        case 'CTD':
        case 'COUNTER':
          if (b) s.count = op === 'CTD' ? a : 0
          else if (rising) s.count = Math.max(0, s.count + (op === 'CTD' ? -1 : 1))
          result = +(op === 'CTD' ? s.count <= 0 : s.count >= a)
          break
        default:
          if (!tokens.length) throw Error('Arguments · ' + dest)
          if (ok)
            switch (op) {
              case 'AND':
                result = +args.every(Boolean)
                break
              case 'OR':
                result = +args.some(Boolean)
                break
              case 'NAND':
                result = +!args.every(Boolean)
                break
              case 'NOR':
                result = +!args.some(Boolean)
                break
              case 'NOT':
                result = +!a
                break
              case 'XOR':
                result = +(!!a !== !!b)
                break
              case 'MOVE':
                result = a
                break
              case 'ADD':
                result = a + b
                break
              case 'SUB':
                result = a - b
                break
              case 'MULTIPLY':
                result = a * b
                break
              case 'DIVIDE':
                if (!b) throw Error('Division by zero')
                result = a / b
                break
              case 'SELECT':
                result = a ? b : d
                break
              case 'LIMIT':
                if (b > d) throw Error('Limits')
                result = Math.min(d, Math.max(b, a))
                break
              case 'COMPARE':
                result = +compare(a, d, tokens[1])
                break
            }
      }
      if (!Number.isFinite(result)) throw Error('Nonfinite signal')
      s.done = !!result
      s.prev = ok
      this.states.set(r.id, s)
      m[dest] = result
    }
    const p = c.pid
    if (p.enabled) {
      if (!writable.test(p.output) || p.min > p.max) throw Error('PID output')
      this.elapsed += dt
      if (this.elapsed + 1e-10 >= p.period) {
        const t = this.elapsed
        this.elapsed = 0
        const e = p.setpoint - value(p.input, m),
          d = (e - (this.lastError ?? e)) / t
        this.lastError = e
        this.derivative += ((d - this.derivative) * t) / (p.filter + t)
        const base = p.kp * e + (p.mode.includes('D') ? p.kd * this.derivative : 0)
        const du = p.mode.includes('I') ? e * t * p.ki : 0
        if ((base + this.integral < p.max || du < 0) && (base + this.integral > p.min || du > 0))
          this.integral += du
        m[p.output] = Math.max(
          p.min,
          Math.min(
            p.max,
            p.mode === 'Manual' ? p.manual : base + (p.mode.includes('I') ? this.integral : 0),
          ),
        )
      }
    }
    if (c.interlock) {
      const pair = c.interlock.split(/[ ,]+/)
      if (pair.filter((x) => value(x, m)).length > 1) {
        for (const k of pair) m[k] = 0
        this.memory = m
        throw Error('Interlock')
      }
    }
    this.memory = m
    this.scans++
    this.ms = performance.now() - start
    return m
  }
  stop() {
    for (const key of Object.keys(this.memory)) if (/^(Q|AQ)/.test(key)) this.memory[key] = 0
  }
}
