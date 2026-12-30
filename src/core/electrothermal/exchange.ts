import { config, requireModel, type Config } from './model'
import { grid } from './grid'
import type { Result } from './engine'

const units = {
  model: {
    length: 'mm',
    width: 'mm',
    thickness: 'mm',
    opening: 'mm',
    rho20: 'nΩ m at 20 °C',
    coefficient: '1/K',
    k: 'W/(m K)',
    E: 'GPa',
    nu: '1',
    expansion: 'µm/(m K)',
    density: 'kg/m³',
    amps: 'A',
    millivolts: 'mV',
    h: 'W/(m² K)',
    ambient: '°C',
  },
  field: { x: 'm', y: 'm', phi: 'V', J: 'A/m²', Jx: 'A/m²', Jy: 'A/m²', q: 'W/m³', T: '°C' },
  metrics: {
    input: 'A',
    output: 'A',
    ampsError: 'A',
    maxImbalance: 'A',
    ohms: 'Ω',
    volts: 'V',
    watts: 'W',
    joule: 'W',
    convection: 'W',
    terminals: 'W',
    residual: 'W',
    maxT: '°C',
    maxJ: 'A/m²',
  },
  history: 'K',
  ms: 'ms',
}
export function report(c: Config, result: Result, reference?: Result['metrics']) {
  return JSON.stringify({
    format: 'bara.electrothermal',
    version: 1,
    config: c,
    units,
    result,
    reference,
  })
}
export function readReport(s: string) {
  const data = JSON.parse(s)
  requireModel(
    data?.format === 'bara.electrothermal' &&
      data.version === 1 &&
      data.config?.model &&
      data.config.version === 1,
    'IMPORT',
  )
  const c = config.strict().parse(data.config)
  grid(c.model)
  if (c.baseline) grid(c.baseline)
  return c
}
export function fieldCSV(r: Result) {
  return [
    'i,j,x_m,y_m,temperature_degC,potential_V,Jx_A_m2,Jy_A_m2,J_A_m2,q_W_m3',
    ...r.field.map(({ i, j, x, y, T, phi, Jx, Jy, J, q }) =>
      [i, j, x, y, T, phi, Jx, Jy, J, q].join(','),
    ),
  ].join('\r\n')
}
