import { type Study } from '../model'
import { sum } from './61'
import { compareFields, compareDay, rmse } from './71'
export const reserved = (t: number) => t % 4 === 3
export function fitLoads(day: ReturnType<typeof compareDay>) {
  const train = day.filter((h) => !reserved(h.t))
  const shift = (t: number) => t >= 8 && t < 18
  const group = (on: boolean) =>
    train.filter((h) => shift(h.t) === on).map((h) => h.actual - h.heat - h.water)
  const x = group(false),
    y = group(true)
  const a = sum(x) / x.length,
    b = sum(y) / y.length
  const clamp = (v: number) => Math.max(0, Math.min(1000, v))
  // Interior solution and the least-squares minima on the four box edges.
  const candidates = [[clamp(a), clamp(b - a)]]
  for (const k of [0, 1000]) {
    candidates.push([k, clamp(b - k)], [clamp((sum(x) + sum(y) - k * y.length) / train.length), k])
  }
  const cost = ([base, extra]: number[]) =>
    x.length * (a - base) ** 2 + y.length * (b - base - extra) ** 2
  const [siteBase, shiftKW] = candidates.sort((s, t) => cost(s) - cost(t))[0]
  const fitted = day.map((h) => {
    const load = h.water + h.heat + siteBase + (shift(h.t) ? shiftKW : 0)
    return { ...h, estimate: load, err: load - h.actual }
  })
  const test = fitted.filter((h) => reserved(h.t))
  return {
    siteBase,
    shiftKW,
    fitted,
    before: rmse(test.map((h) => h.diff)),
    after: rmse(test.map((h) => h.err)),
  }
}
export default {
  id: 72,
  name: 'Load calibration|부하 보정',
  note: 'Fit 18 hours, reserve every fourth hour (flag 1). Inspect validation RMSE before applying. One day only.|18개 시간으로 보정하고 매 4번째 종료 시각(표시 1)을 검증에 사용합니다. 적용 전 검증 RMSE를 확인하세요. 하루 자료만 사용합니다.',
  fields: compareFields,
  solve(p, data) {
    const a = fitLoads(compareDay(p, data))
    return {
      pair: [1, 2],
      transfer: {
        id: 71,
        label: 'Apply fit to 71|71번에 보정 적용',
        values: { siteBase: a.siteBase, shiftKW: a.shiftKW },
      },
      metrics: [
        ['Base fit|상시 추정', a.siteBase, 'kW'],
        ['Shift fit|근무 추정', a.shiftKW, 'kW'],
        ['Validation before|검증 RMSE 전', a.before, 'kW'],
        ['Validation after|검증 RMSE 후', a.after, 'kW'],
      ],
      columns: [
        ['Hour end|종료 시각', 'h'],
        ['Fit|보정값', 'kW'],
        ['Record|기록', 'kW'],
        ['Original|기존', 'kW'],
        ['Error|보정 오차', 'kW'],
        ['Validation|검증', '1'],
        ['Net error after PV|발전 반영 순수요 오차', 'kW'],
      ],
      rows: a.fitted.map((h) => [
        h.t + 1,
        h.estimate,
        h.actual,
        h.load,
        h.err,
        +reserved(h.t),
        h.err - h.pvDiff,
      ]),
    }
  },
} satisfies Study
