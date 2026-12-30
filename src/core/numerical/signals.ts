import { check, count, finite, norm, type V } from './scalar'
export class Complex {
  constructor(
    public re: number,
    public im = 0,
  ) {
    finite(re)
    finite(im)
  }
  static polar(r: number, t: number) {
    return new Complex(r * Math.cos(t), r * Math.sin(t))
  }
  get magnitude() {
    return Math.hypot(this.re, this.im)
  }
  get phase() {
    return Math.atan2(this.im, this.re)
  }
  conj() {
    return new Complex(this.re, -this.im)
  }
  plus(z: Complex) {
    return new Complex(this.re + z.re, this.im + z.im)
  }
  minus(z: Complex) {
    return new Complex(this.re - z.re, this.im - z.im)
  }
  times(z: Complex) {
    return new Complex(this.re * z.re - this.im * z.im, this.im * z.re + this.re * z.im)
  }
  div(z: Complex) {
    return this.times(z.conj()).times(new Complex(1 / z.magnitude ** 2))
  }
}
export function transform(a: Complex[], inverse = false, fast = true): Complex[] {
  const n = count(a.length, fast ? 65536 : 4096)
  check(!fast || !(n & (n - 1)), 'FFT POWER OF TWO')
  function run(x: Complex[]): Complex[] {
    const n = x.length,
      theta = ((inverse ? 2 : -2) * Math.PI) / n
    if (n === 1) return x
    if (!fast)
      return x.map((_, i) =>
        x.reduce((s, z, j) => s.plus(z.times(Complex.polar(1, i * j * theta))), new Complex(0)),
      )
    const e = run(x.filter((_, i) => !(i % 2))),
      o = run(x.filter((_, i) => i % 2))
    return x.map((_, i) => e[i % (n / 2)].plus(o[i % (n / 2)].times(Complex.polar(1, theta * i))))
  }
  const y = run(a)
  return inverse ? y.map((z) => z.times(new Complex(1 / n))) : y
}
export function spectrum(a: V, fs: number, window = 'Rectangular', fast = true) {
  const n = count(a.length, 65536)
  check(fs > 0 && n >= 4)
  const w = a.map((_, i) => {
    const t = (2 * Math.PI * i) / (n - 1)
    return window === 'Hann'
      ? 0.5 - 0.5 * Math.cos(t)
      : window === 'Hamming'
        ? 0.54 - 0.46 * Math.cos(t)
        : window === 'Blackman'
          ? 0.42 - 0.5 * Math.cos(t) + 0.08 * Math.cos(2 * t)
          : 1
  })
  const g = w.reduce((s, v) => s + v),
    z = transform(
      a.map((x, i) => new Complex(x * w[i])),
      false,
      fast,
    )
  const points = z
    .slice(0, 1 + Math.floor(n / 2))
    .map((v, i) => [(i * fs) / n, (v.magnitude / g) * (i && 2 * i !== n ? 2 : 1), v.phase])
  return {
    points,
    peak: points.reduce((a, b) => (a[1] > b[1] ? a : b))[0],
    nyquist: fs / 2,
    rms: norm(a) / Math.sqrt(n),
  }
}
export function filter(x: V, fs: number, cut: number, method: string, width = 5) {
  check(cut > 0 && cut < fs / 2)
  count(width)
  let s = 0,
    m = 0
  const g = 1 - Math.exp((-2 * Math.PI * cut) / fs)
  return x.map((v, i) => {
    s += g * (v - s)
    m += v - (x[i - width] ?? 0)
    return method === 'Moving' ? m / Math.min(width, i + 1) : method === 'High' ? v - s : s
  })
}
