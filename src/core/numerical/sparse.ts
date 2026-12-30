import { check, count, finite, valid, type V, type M } from './scalar'
export type Entry = [number, number, number]
export class CSR {
  ptr: Int32Array
  col: Int32Array
  data: Float64Array
  constructor(
    public n: number,
    public m: number,
    entries: Entry[],
  ) {
    count(n, 200000)
    count(m, 200000)
    check(entries.length <= 1000000, 'MEMORY LIMIT')
    const map = new Map<number, number>()
    for (const [i, j, v] of entries) {
      check(Number.isInteger(i) && Number.isInteger(j) && i >= 0 && i < n && j >= 0 && j < m)
      const k = i * m + j
      map.set(k, finite((map.get(k) ?? 0) + v))
    }
    const keys = [...map.keys()].filter((k) => map.get(k)).sort((a, b) => a - b)
    this.ptr = new Int32Array(n + 1)
    this.col = Int32Array.from(keys, (k) => k % m)
    this.data = Float64Array.from(keys, (k) => map.get(k)!)
    for (const k of keys) this.ptr[Math.floor(k / m) + 1]++
    for (let i = 1; i <= n; i++) this.ptr[i] += this.ptr[i - 1]
  }
  static from(a: M) {
    return new CSR(
      a.length,
      a[0].length,
      a.flatMap((r, i) => {
        check(r.length === a[0].length)
        return r.flatMap((v, j): Entry[] => (v === 0 ? [] : [[i, j, v]]))
      }),
    )
  }
  get bytes() {
    return this.ptr.byteLength + this.data.byteLength + this.col.byteLength
  }
  row(i: number, f: (j: number, v: number) => void) {
    for (let k = this.ptr[i]; k < this.ptr[i + 1]; k++) f(this.col[k], this.data[k])
  }
  coo() {
    const out: Entry[] = []
    for (let i = 0; i < this.n; i++) this.row(i, (j, v) => out.push([i, j, v]))
    return out
  }
  csc() {
    const t = new CSR(
      this.m,
      this.n,
      this.coo().map(([i, j, v]) => [j, i, v]),
    )
    return { ptr: t.ptr, row: t.col, data: t.data }
  }
  plus(b: CSR) {
    check(this.n === b.n && this.m === b.m)
    return new CSR(this.n, this.m, [...this.coo(), ...b.coo()])
  }
  times(b: CSR) {
    check(this.m === b.n)
    const e: Entry[] = []
    for (let i = 0; i < this.n; i++)
      this.row(i, (k, v) =>
        b.row(k, (j, w) => {
          check(e.length < 1e6, 'MEMORY LIMIT')
          e.push([i, j, v * w])
        }),
      )
    return new CSR(this.n, b.m, e)
  }
  mv(x: V) {
    check(x.length === this.m)
    return valid(
      Array.from({ length: this.n }, (_, i) => {
        let s = 0
        this.row(i, (j, v) => (s += x[j] * v))
        return s
      }),
    )
  }
}
