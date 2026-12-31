import { type Study, ensure } from '../model'
import { trajectory, vessel } from './56'
export default {
  id: 57,
  name: 'Two-point control|상하한 수위 제어',
  note: 'Initially off unless at or below the low limit. Start and stop on sampled levels.|하한 이하에서 기동하고 상한 이상에서 정지합니다. 중간 영역의 초기 상태는 정지입니다.',
  fields: [
    ...vessel,
    ['lowPct', 'Start below|기동 하한', '%', 35, 0, 99],
    ['highPct', 'Stop above|정지 상한', '%', 65, 1, 100],
  ],
  solve(p) {
    ensure(p.lowPct < p.highPct, 'Check upper and lower levels|상한이 하한보다 커야 합니다')
    let on = false,
      starts = 0,
      active = 0
    const r = trajectory(p, (_, level) => {
      if (!on && level <= p.lowPct) {
        on = true
        starts++
      }
      if (level >= p.highPct) on = false
      if (on) active++
      return { inlet: on ? p.feedMax : 0 }
    })
    r.metrics.splice(0, 2, ['Starts|기동 횟수', starts, '1'], ['Duty cycle|가동률', active / 6, '%'])
    return r
  },
} satisfies Study
