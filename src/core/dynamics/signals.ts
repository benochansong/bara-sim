import { check } from '../numerical/scalar'
import { Complex, transform } from '../numerical/signals'
import { type Model } from './model'
type Settings = Model['signal']
export type Signal = NonNullable<Settings['record']>
export { readCSV } from './instrument'
export function analyze({ samples, rate }: Signal, config: Settings) {
  const n = 2 ** Math.floor(Math.log2(samples.length))
  const values = samples.slice(0, n)
  const mean = values.reduce((s, x) => s + x, 0) / n
  const signal = values.map((x) => (config.center ? x - mean : x))
  const window = values.map((_, i) => {
    const theta = (2 * Math.PI * i) / (n - 1)
    return config.window === 'Hann'
      ? 0.5 - 0.5 * Math.cos(theta)
      : config.window === 'Hamming'
        ? 0.54 - 0.46 * Math.cos(theta)
        : config.window === 'Blackman'
          ? 0.42 - 0.5 * Math.cos(theta) + 0.08 * Math.cos(2 * theta)
          : 1
  })
  const power = window.reduce((s, w) => s + w * w, 0),
    gain = window.reduce((s, w) => s + w, 0)
  const input = signal.map((v, i) => new Complex(v * window[i]))
  const weighted = input.reduce((s, v) => s + v.re * v.re, 0) / power
  const rms = Math.sqrt(signal.reduce((s, v) => s + v * v, 0) / n)
  const df = rate / n
  const rows = transform(input)
    .slice(0, n / 2 + 1)
    .map((v, i) => {
      const factor = i === 0 || i === n / 2 ? 1 : 2
      return {
        hz: i * df,
        amp: (factor * v.magnitude) / gain,
        psd: (factor * v.magnitude ** 2) / (rate * power),
      }
    })
  const integral = rows.reduce((s, r) => s + r.psd * df, 0)
  check(Math.abs(integral - weighted) <= 1e-8 * Math.max(1, weighted), 'POWER')
  const peaks = rows
    .filter(
      ({ amp }, i) =>
        i > 0 && amp > rows[i - 1].amp && amp > (rows[i + 1]?.amp ?? -1) && amp > rms * 1e-7,
    )
    .sort((a, b) => b.amp - a.amp)
    .slice(0, 5)
  return { n, df, mean, rows, rms, peaks, integral, weighted }
}
