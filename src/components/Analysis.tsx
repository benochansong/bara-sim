import { useTerm } from '../i18n/terms'
import { useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'
import { live } from '../core/simulation/Runtime'
import { download } from '../core/project/actions'
import { useT, useEditor, edit } from '../stores/editor'
export function Analysis() {
  const term = useTerm()
  const { project, page } = useEditor(),
    industrial = page === 'industrial'
  const data = live((s) => s.data),
    [key, choose] = useState('Speed m/s'),
    t = useT(),
    row = data.at(-1),
    keys = Object.keys(row ?? {}),
    pref =
      page === 'electrical'
        ? project.control.metric
        : page === 'fluid'
          ? project.fluid.metric
          : industrial
            ? project.factory.metric
            : key,
    metric = keys.includes(pref) ? pref : keys[1]
  if (!row) return <p>{t('Run or step to collect samples.', '실행하거나 한 단계 진행하세요.')}</p>
  return (
    <>
      <h3>{t('Live data', '실시간 데이터')} · SI</h3>
      <select
        value={metric}
        onChange={(e) =>
          page === 'electrical'
            ? edit({ control: { ...project.control, metric: e.target.value } })
            : page === 'fluid'
              ? edit({ fluid: { ...project.fluid, metric: e.target.value } })
              : industrial
                ? edit({ factory: { ...project.factory, metric: e.target.value } })
                : choose(e.target.value)
        }
      >
        {keys.slice(1).map((k) => (
          <option key={k} value={k}>
            {term(k)}
          </option>
        ))}
      </select>
      <LineChart width={248} height={160} data={data.slice(-200)}>
        <XAxis
          dataKey="Time"
          type="number"
          domain={['dataMin', 'dataMax']}
          tickFormatter={(v) => v.toFixed(1) + 's'}
        />
        <YAxis width={48} tickFormatter={(v) => Number(v.toPrecision(3)).toString()} />
        <Line
          name={term(metric)}
          dataKey={metric}
          dot={false}
          isAnimationActive={false}
          stroke="#39c8ff"
        />
        <Tooltip contentStyle={{ background: '#102030' }} />
      </LineChart>
      <button
        onClick={() => {
          const fields = Array.from(new Set(data.flatMap((x) => Object.keys(x))))
          download(
            'samples.csv',
            [fields.join(','), ...data.map((x) => fields.map((k) => x[k]).join(','))].join('\n'),
          )
        }}
      >
        {t('Export CSV', 'CSV 내보내기')}
      </button>
      <dl>
        {keys.map((k) => (
          <div style={{ display: 'contents' }} key={k}>
            <dt>{term(k)}</dt>
            <dd>{Number(row[k].toFixed(4))}</dd>
          </div>
        ))}
      </dl>
      {industrial && (
        <p>
          {t(
            'OEE = availability × performance × quality. All stations up / elapsed, ideal cycle × output / uptime (≤ 1), good / total. Counts from virtual stations.',
            'OEE = 가동률 × 성능 × 양품률. 전체 설비 가동 시간/경과 시간, 이상 주기×생산량/가동 시간(최대 1), 양품/생산량. 가상 설비 집계 기준입니다.',
          )}
        </p>
      )}
      {page !== 'fluid' && (
        <small>
          {t(
            'Translational energy only. Potential zero at world origin. Acceleration by velocity difference.',
            '병진 운동 에너지 기준. 위치 에너지 기준점은 원점이며 가속도는 속도 차분값입니다.',
          )}
        </small>
      )}
    </>
  )
}
