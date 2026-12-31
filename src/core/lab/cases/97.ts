import { type Study, type Values } from '../model'
import { type Frames } from './83'
import { prepared, preparedFields } from './84'
import { storeSize } from './44'
export function balances(p: Values, a: Frames) {
  let e = (p.packKWh * p.socStart) / 100,
    v = (p.waterSize * p.waterStart) / 100,
    q = (storeSize(p) * p.fill) / 100
  const running = [0, 0, 0, 0],
    max = [0, 0, 0, 0]
  const rows = a.map((h) => {
    const { b, hot, tank, dt } = h
    const residual = [
      dt * (h.pv + h.buy + b.discharge - h.sell - h.cut - h.hp - h.pump - h.served - b.charge),
      e + dt * ((b.charge * p.chargeEff) / 100 - (b.discharge * 100) / p.disEff) - b.e,
      q + h.hp * hot.cop * dt - hot.served - hot.loss - hot.next,
      v + tank.pumped - tank.served - tank.next,
    ]
    residual.forEach((x, i) => {
      running[i] += x
      max[i] = Math.max(max[i], Math.abs(x))
    })
    e = b.e
    q = hot.next
    v = tank.next
    return [h.end, ...residual, ...running]
  })
  return { rows, max, running }
}
export default {
  id: 97,
  name: 'Balance audit|독립 수지 검증',
  fields: preparedFields,
  note: 'Independent signed balances. Metrics are peak absolute interval residuals. Round-off can be nonzero.|독립 수지식의 부호 있는 잔차입니다. 지표는 구간 절댓값의 최대이며 반올림 오차가 남을 수 있습니다.',
  solve(p, s) {
    const { rows, max } = balances(p, prepared(p, s))
    return {
      rows,
      metrics: [
        ['AC|교류', max[0], 'kWh'],
        ['Battery|배터리', max[1], 'kWh'],
        ['Heat|열', max[2], 'kWh'],
        ['Water|물', max[3], 'm³'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['AC|교류', 'kWh'],
        ['Battery|배터리', 'kWh'],
        ['Heat|열', 'kWh'],
        ['Water|물', 'm³'],
        ['Σ AC|누적 교류', 'kWh'],
        ['Σ Battery|누적 배터리', 'kWh'],
        ['Σ Heat|누적 열', 'kWh'],
        ['Σ Water|누적 물', 'm³'],
      ],
    }
  },
} satisfies Study
