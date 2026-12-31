import { type Study } from '../model'
import { prepared, preparedFields } from './84'
import { episodes, flags, eventColumns } from './86'
import { frames, type SceneFrame } from './91'
export function markers(scene: SceneFrame[]) {
  const starts: number[] = []
  let active = false,
    longest = 0,
    clear = 0
  const rows = scene.map((h, i) => {
    const f = flags(h),
      bad = f.some(Boolean)
    if (!active && bad) starts.push(i)
    active = bad
    clear = bad ? 0 : clear + 5
    longest = Math.max(longest, clear)
    return [h.end, clear, ...f.map(Number), +h.offline]
  })
  return { starts, longest, rows }
}
export default {
  id: 94,
  name: 'Incident replay|공급 중단 재생',
  fields: preparedFields,
  note: 'Replay follows recorded endpoints. Red marker means at least one unmet service. Next event wraps to the first.|구간 종료값을 재생합니다. 빨간 표시등은 공급 부족이며 마지막 이후 첫 중단으로 돌아갑니다.',
  solve(p, s) {
    const scene = frames(p, prepared(p, s)),
      { rows, starts, longest } = markers(scene),
      events = episodes(scene)
    return {
      scene,
      summary: events.spans.length ? { columns: eventColumns, rows: events.spans } : undefined,
      metrics: [
        ['Events|구간 수', starts.length, '1'],
        ['Longest clear|최장 정상', longest, 'min'],
        ['Shortage|부족 시간', events.minutes, 'min'],
        ['Outside outage|정전 외 부족', rows.filter((r) => !r[1] && !r[5]).length * 5, 'min'],
      ],
      columns: [
        ['End|종료', 'min'],
        ['Clear streak|연속 정상', 'min'],
        ['Base gap|전기 부족', '1'],
        ['Heat gap|열 부족', '1'],
        ['Water gap|물 부족', '1'],
        ['Outage|정전', '1'],
      ],
      rows,
    }
  },
} satisfies Study
