import type { Grid } from './catalog'
type F = Grid['finance']
export const price = (f: F) =>
  f.contract === 'PPA' ? f.ppa : f.contract === 'Sale' ? f.sale : f.smp + (f.recMWh * f.recWeight) / 1000
export const npv = (cash: number[], r: number) => cash.reduce((n, c, j) => n + c / (1 + r) ** j, 0)
export function irr(cash: number[]) {
  if (cash[0] >= 0 || cash.slice(1).some((x) => x < 0)) return
  let a = -0.99,
    b = 100
  if (npv(cash, a) < 0 || npv(cash, b) > 0) return
  for (let j = 0; j < 80; j++) {
    const m = (a + b) / 2
    if (npv(cash, m) > 0) a = m
    else b = m
  }
  return (a + b) / 2
}
export function financial(f: F, kwh: number, sales: number, savings: number, purchases: number) {
  const cap =
      f.land +
      f.pv +
      f.wind +
      f.inverter +
      f.ess +
      f.transformer +
      f.connection +
      f.construction +
      f.engineering +
      f.financing,
    op = f.maintenance + f.insurance + f.lease + f.staff + f.other,
    cash = [-cap],
    cost = [cap],
    output = [0]
  for (let i = 1; i <= f.years; i++) {
    const factor = (1 - f.decline) ** (i - 1),
      amount = op + (i === f.replaceYear ? f.replacement : 0) - (i === f.years ? f.residual : 0)
    cost.push(amount)
    output.push(kwh * factor)
    cash.push((sales + savings) * factor - amount)
  }
  const pv = npv(output, f.discount),
    net = sales + savings - op,
    r = irr(cash)
  return {
    CAPEX: cap,
    'Annual kWh': kwh,
    Sales: sales,
    Savings: savings,
    Purchases: purchases,
    OPEX: op,
    'Annual benefit': net,
    'Payback years': net > 0 ? cap / net : undefined,
    NPV: npv(cash, f.discount),
    LCOE: pv > 0 ? npv(cost, f.discount) / pv : undefined,
    'IRR %': r === undefined ? undefined : r * 100,
  }
}
