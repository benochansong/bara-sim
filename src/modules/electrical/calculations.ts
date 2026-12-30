export const synchronous = (hz: number, poles: number) => {
  if (poles <= 0 || hz < 0) throw Error('Invalid input')
  return (120 * hz) / poles
}
export function slip(ns: number, rpm: number) {
  if (ns <= 0) throw Error('Invalid input')
  return (ns - rpm) / ns
}
export const kWh = (watts: number, seconds: number) => (watts * seconds) / 3600000
export function calculate(
  V: number,
  R: number,
  B: number,
  I: number,
  t: number,
  pf: number,
  hz: number,
  poles: number,
  rpm: number,
  output: number,
) {
  if (R <= 0 || B <= 0 || I <= 0 || V <= 0 || hz <= 0 || pf < 0 || pf > 1) throw Error('Invalid input')
  const ns = synchronous(hz, poles)
  return {
    'V = IR': I * R,
    'I = V/R': V / R,
    'R = V/I': V / I,
    'P = VI (W)': V * I,
    'I²R (W)': I * I * R,
    'V²/R (W)': (V * V) / R,
    'ΣR Ω': R + B,
    'R ∥ Ω': 1 / (1 / R + 1 / B),
    'E Wh': (V * I * t) / 3600,
    'E kWh': kWh(V * I, t),
    '1φ W': V * I * pf,
    '3φ W': Math.sqrt(3) * V * I * pf,
    'Ns RPM': ns,
    'Slip %': 100 * slip(ns, rpm),
    'η DC %': (100 * output) / (V * I),
  }
}
export function waveform(kind: string, rms: number, hz: number, deg: number, time: number) {
  const a = time * hz * 2 * Math.PI + (deg * Math.PI) / 180
  return (
    rms *
    (kind === 'Sine'
      ? Math.SQRT2 * Math.sin(a)
      : kind === 'Square'
        ? Math.sign(Math.sin(a))
        : kind === 'Triangle'
          ? ((Math.sqrt(3) * 2) / Math.PI) * Math.asin(Math.sin(a))
          : 1)
  )
}
