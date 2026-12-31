import { type Study, type Values } from '../model'
import { faultFields, faultTrial } from './59'
export function assess(p: Values) {
  const r = faultTrial(p),
    mae = r.rows.slice(1).reduce((a, row) => a + Math.abs(row[1] - p.setPct), 0) / 600
  const lost = r.metrics[2][1] + r.metrics[3][1]
  return { mae, lost, score: mae + p.lossWeight * lost }
}
export default {
  id: 60,
  name: 'PI comparison|PI 후보 비교',
  note: 'Rank by worst mean absolute error + weighted water loss (spill + shortage) across unbiased and biased runs. Same lag. Current = 1 identifies the original gains.|동일 지연에서 편향 유무별 평균 절대오차와 가중 물 손실(넘침+부족)의 합 중 큰 값으로 정렬합니다. 현재 설정 열의 1은 기존 이득입니다.',
  fields: [...faultFields, ['lossWeight', 'Loss weight|물 손실 가중치', '%p/m³', 20, 0, 500]],
  solve(p) {
    const trials = (kp: number, ki: number, base = 0) => {
      const test = { ...p, gainP: kp, gainI: ki }
      const a = assess({ ...test, biasPct: 0 }),
        b = assess(test)
      return [Math.max(a.score, b.score), kp, ki, a.mae, b.mae, a.lost, b.lost, base]
    }
    const start = trials(p.gainP, p.gainI, 1),
      all = [start]
    for (const k of [1, 2, 4, 6, 10, 16])
      for (const i of [0, 0.01, 0.02, 0.035, 0.06, 0.1])
        if (k !== p.gainP || i !== p.gainI) all.push(trials(k, i))
    all.sort((a, b) => a[0] - b[0])
    const [score, k, i] = all[0]
    return {
      metrics: [
        ['Selected P|선택 P', k, '1'],
        ['Selected I|선택 I', i, '1/s'],
        ['Worst score|최악 점수', score, '%p'],
        ['Score decrease|점수 감소', start[0] - score, '%p'],
      ],
      columns: [
        ['Rank|순위', '1'],
        ['Score|점수', '%p'],
        ['P', '1'],
        ['I', '1/s'],
        ['No bias MAE|무편향 평균오차', '%p'],
        ['With bias MAE|편향 평균오차', '%p'],
        ['No bias loss|무편향 손실', 'm³'],
        ['With bias loss|편향 손실', 'm³'],
        ['Current|현재 설정', '1'],
      ],
      rows: all.map((a, i) => [i + 1, ...a]),
      transfer: { id: 59, values: { gainP: k, gainI: i }, label: 'Inspect selected PI|선택 PI 검토' },
    }
  },
} satisfies Study
