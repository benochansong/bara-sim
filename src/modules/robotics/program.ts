export const blocks = [
  'MOVEJ P1',
  'MOVEL P1',
  'MOVEC P1 P2',
  'GRIP_OPEN',
  'GRIP_CLOSE',
  'WAIT 0.5',
  'READ_INPUT I0.0 X',
  'SET_OUTPUT OUT 1',
  'IF X',
  'ELSE',
  'ENDIF',
  'LOOP 2',
  'ENDLOOP',
  'CALL SUB',
  'PROGRAM SUB',
  'RETURN',
  'END',
  'HOME',
  'STOP',
]
export function compile(text: string) {
  const lines = text
      .toUpperCase()
      .split('\n')
      .map((s) => s.split('#')[0].trim().split(/\s+/)),
    stack: number[] = [],
    jump = new Map<number, number>(),
    subs = new Map<string, number>()
  const fail = (i: number) => {
    throw Error('Syntax L' + (i + 1))
  }
  lines.forEach(([op, a, b, ...extra], i) => {
    if (!op) return
    const def = blocks.find((x) => x.split(' ')[0] === op)
    if (
      !def ||
      extra.length ||
      def.split(' ').length !== 1 + Number(!!a) + Number(!!b) ||
      [a, b].some((x) => x && !/^[A-Z0-9_.]+$/.test(x))
    )
      fail(i)
    if (
      (op === 'WAIT' && !(+a >= 0 && +a <= 3600)) ||
      (op === 'LOOP' && !(Number.isInteger(+a) && +a >= 1 && +a <= 1000)) ||
      (op === 'SET_OUTPUT' && !['0', '1'].includes(b))
    )
      fail(i)
    if (op === 'PROGRAM') {
      if (subs.has(a)) fail(i)
      subs.set(a, i)
    }
    if (['IF', 'LOOP', 'PROGRAM'].includes(op)) stack.push(i)
    if (['ELSE', 'ENDIF', 'ENDLOOP', 'END'].includes(op)) {
      const j = stack.pop()
      if (
        j === undefined ||
        !(
          { ELSE: ['IF'], ENDIF: ['IF', 'ELSE'], ENDLOOP: ['LOOP'], END: ['PROGRAM'] } as Record<
            string,
            string[]
          >
        )[op].includes(lines[j][0])
      )
        return fail(i)
      jump.set(j, i)
      if (op === 'ELSE') stack.push(i)
      if (op === 'ENDLOOP') jump.set(i, j)
    }
  })
  if (stack.length) fail(stack[0])
  lines.forEach(([op, a], i) => {
    if (op === 'CALL' && !subs.has(a)) fail(i)
  })
  return { lines, jump, subs }
}
export class VM {
  pc = 0
  steps = 0
  calls: number[] = []
  loops = new Map<number, number>()
  vars: Record<string, number> = Object.create(null)
  constructor(public code: ReturnType<typeof compile>) {}
  next(input: Record<string, number>, bus: Record<string, number>) {
    if (++this.steps > 10000 || this.calls.length > 24) throw Error('Execution limit')
    const i = this.pc++,
      [op, a, b] = this.code.lines[i] ?? ['STOP'],
      j = this.code.jump.get(i) ?? i
    switch (op) {
      case 'READ_INPUT':
        this.vars[b] = input[a] ?? bus[a] ?? 0
        break
      case 'SET_OUTPUT':
        bus[a] = +b
        break
      case 'IF':
        if (!(this.vars[a] ?? input[a] ?? bus[a])) this.pc = j + 1
        break
      case 'ELSE':
        this.pc = j + 1
        break
      case 'LOOP':
        this.loops.set(i, +a)
        break
      case 'ENDLOOP': {
        const n = (this.loops.get(j) ?? 1) - 1
        if (n) {
          this.loops.set(j, n)
          this.pc = j + 1
        }
        break
      }
      case 'CALL':
        this.calls.push(this.pc)
        this.pc = this.code.subs.get(a)! + 1
        break
      case 'END':
      case 'RETURN':
        if (!this.calls.length) return ['STOP']
        this.pc = this.calls.pop()!
        break
      default:
        return [op, a, b]
    }
    return ['']
  }
}
