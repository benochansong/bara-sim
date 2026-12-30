import { check, finite } from './scalar'
type Scope = Record<string, number>
type Fn = (s: Scope) => number
const ops: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  log10: Math.log10,
}
export function expression(source: string, names = ['x'], constants: Scope = {}) {
  check(source.length <= 512)
  const tokens = source.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z_]\w*|\S/gi) ?? []
  check(tokens.length <= 160, 'EXPRESSION LIMIT')
  let i = 0
  function parse(min = 0, d = 0): Fn {
    check(d <= 24, 'DEPTH LIMIT')
    const t = tokens[i++]
    let f: Fn
    if (t === '-' || t === '+') {
      const a = parse(3, d + 1)
      f = (s) => (t === '-' ? -a(s) : a(s))
    } else if (t === '(' || Object.hasOwn(ops, t)) {
      if (t !== '(') check(tokens[i++] === '(')
      const a = parse(0, d + 1)
      check(tokens[i++] === ')', 'EXPECTED )')
      f = t === '(' ? a : (s) => finite(ops[t](a(s)))
    } else if (Number.isFinite(Number(t))) f = () => Number(t)
    else if (t === 'pi' || t === 'e') f = () => (t === 'pi' ? Math.PI : Math.E)
    else if (Object.hasOwn(constants, t)) f = () => finite(constants[t])
    else {
      check(names.includes(t), 'UNKNOWN VARIABLE ' + t)
      f = (s) => finite(s[t])
    }
    while (i < tokens.length) {
      const op = tokens[i],
        p = ['+', '-'].includes(op) ? 1 : ['*', '/'].includes(op) ? 2 : op === '^' ? 3 : 0
      if (!p || p < min) break
      i++
      const a = f,
        b = parse(p + (p === 3 ? 0 : 1), d + 1)
      f = (s) => {
        const x = a(s),
          y = b(s)
        return finite(
          op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '/' ? x / y : x ** y,
        )
      }
    }
    return f
  }
  const result = parse()
  check(i === tokens.length, 'INVALID SYNTAX')
  return result
}
