import type { Unit } from './catalog'
export const clamp = (x: number, l: number, h: number) => Math.min(h, Math.max(l, x))
export function uValue(layers: Unit['layers']) {
  return 1 / layers.reduce((r, l) => r + l.d / l.k, 0.13 + 0.04)
}
export const heat = (u: number, a: number, d: number) => u * a * d
export const radiation = (e: number, a: number, t: number, s: number) =>
  e * 5.670374419e-8 * a * ((t + 273.15) ** 4 - (s + 273.15) ** 4)
export const waterHeat = (m: number, d: number) => 4180 * m * d
export const ratio = (x: number, y: number) => (y > 0 ? x / y : undefined)
export const energy = (kw: number, h: number) => kw * h
export function ach(flow: number, volume: number) {
  if (!(volume > 0 && flow >= 0)) throw Error('m³')
  return (flow * 3600) / volume
}
export function cycle(m: number, h1: number, h2: number, h3: number) {
  if (!(m > 0 && h2 > h1 && h1 > h3)) throw Error('h₂ > h₁ > h₃')
  const cooling = m * (h1 - h3),
    power = m * (h2 - h1),
    reject = m * (h2 - h3)
  return { cooling, power, reject, COP: cooling / power, HP: reject / power, USRT: cooling / 3.517 }
}
export function tower(hot: number, cold: number, wet: number) {
  cold = Math.min(hot, Math.max(wet, cold))
  return { cold, range: hot - cold, approach: cold - wet }
}
export function exchanger(
  hot: number,
  cold: number,
  a: number,
  b: number,
  ua: number,
  parallel = false,
) {
  const min = Math.min(a, b) * 4180,
    ratio = min / (Math.max(a, b) * 4180),
    ntu = ua / min,
    x = Math.exp(-ntu * (1 - ratio))
  if (!(min > 0 && ua > 0)) throw Error('Flow / UA')
  const eff = parallel
    ? (1 - Math.exp(-ntu * (1 + ratio))) / (1 + ratio)
    : ratio === 1
      ? ntu / (1 + ntu)
      : (1 - x) / (1 - ratio * x)
  const q = eff * min * (hot - cold)
  return { q, hot: hot - q / (4180 * a), cold: cold + q / (4180 * b), eff, lmtd: q / ua }
}
export function duct(q: number, w: number, h: number, l: number, round = false, k = 0) {
  if (!(w > 0 && h > 0 && l > 0 && q >= 0)) throw Error('Duct')
  const area = round ? (Math.PI * w * w) / 4 : w * h,
    d = round ? w : (2 * w * h) / (w + h),
    speed = q / area
  return { area, d, speed, drop: ((0.02 * l) / d + k) * 0.6 * speed ** 2 }
}
// ASHRAE Fundamentals 2017 ch.1 eq. 5,6 (SI), PsychroLib reference
export function sat(c: number) {
  const t = c + 273.15
  return (
    Math.exp(
      c <= 0.01
        ? -5674.5359 / t +
            6.3925247 -
            0.009677843 * t +
            6.2215701e-7 * t * t +
            2.0747825e-9 * t ** 3 -
            9.484024e-13 * t ** 4 +
            4.1635019 * Math.log(t)
        : -5800.2206 / t +
            1.3914993 -
            0.048640239 * t +
            4.1764768e-5 * t * t -
            1.4452093e-8 * t ** 3 +
            6.5459673 * Math.log(t),
    ) / 1000
  )
}
export function humidity(t: number, rh: number, p: number) {
  const v = (sat(t) * clamp(rh, 0, 100)) / 100
  if (p <= v) throw Error('Pressure')
  return (0.621945 * v) / (p - v)
}
export const relative = (t: number, w: number, p: number) =>
  clamp((100 * w * p) / (0.621945 + w) / sat(t), 0, 100)
export const enthalpy = (t: number, w: number) => 1.006 * t + w * (2501 + 1.86 * t)
export function psychro(t: number, rh: number, p: number) {
  if (t < -50 || t > 60 || rh < 0 || rh > 100 || p < 70 || p > 110)
    throw Error('−50 … 60 °C / 70 … 110 kPa')
  const w = humidity(t, rh, p),
    h = enthalpy(t, w)
  function root(f: (x: number) => number) {
    let lo = -100,
      hi = t
    for (let i = 0; i < 32; i++) {
      const m = (lo + hi) / 2
      if (f(m) > 0) hi = m
      else lo = m
    }
    return hi
  }
  return {
    w,
    h,
    dew: rh ? root((x) => sat(x) - (sat(t) * rh) / 100) : undefined,
    wet: root((x) => enthalpy(x, humidity(x, 100, p)) - h),
    volume: (0.287042 * (273.15 + t) * (1 + 1.607858 * w)) / p,
  }
}
export function mix(t: number, w: number, t2: number, w2: number, x: number) {
  const h = enthalpy(t, w) * (1 - x) + enthalpy(t2, w2) * x,
    m = w * (1 - x) + w2 * x
  return { t: (h - 2501 * m) / (1.006 + 1.86 * m), w: m, h }
}
