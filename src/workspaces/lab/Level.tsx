import { useState } from 'react'
import { useT } from '../../stores/editor'
import { fmt } from '../dynamics/common'
export function Level({ rows }: { rows: number[][] }) {
  const [i, seek] = useState(300),
    t = useT()
  const [time, level, q, , out, spill, short, sensor, trip] = rows[i]
  return (
    <div className="dy-box">
      <div className="dy-row">
        <h3>{t('Tank section', '저수조 단면')}</h3>
        <b>
          {time} s · {fmt(level, 1)}%
        </b>
      </div>
      <svg
        viewBox="0 0 540 116"
        width="100%"
        style={{ maxHeight: 150 }}
        role="img"
        aria-label={t('Level', '수위') + ' ' + level + '%'}
      >
        <path d="M12 18H172V42M358 92H525" fill="none" stroke="#304760" strokeWidth="9" />
        <path d="M12 18H172V42" fill="none" stroke={q ? '#43dabd' : 'none'} strokeWidth="4" />
        <path d="M358 92H525" stroke={out ? '#70bbff' : 'none'} strokeWidth="4" />
        <rect x="148" y={106 - 0.9 * level} width="210" height={0.9 * level} fill="#127ea3" />
        <path d="M148 10V106H358V10" fill="none" stroke="#aac3d7" strokeWidth="3" />
        <path
          d={'M143 ' + (106 - 0.9 * sensor) + 'h221'}
          stroke="#ffc879"
          strokeDasharray="6 4"
          strokeWidth="2"
        />
        <text x="16" y="48">
          {fmt(q, 2)} L/s
        </text>
        <text x="404" y="76">
          {fmt(out, 2)} L/s
        </text>
        <text x="251" y="63" textAnchor="middle">
          {fmt(level, 2)}%
        </text>
      </svg>
      <input
        type="range"
        aria-label={t('Inspect second', '시각 탐색')}
        value={i}
        min={0}
        max={rows.length - 1}
        onChange={(e) => seek(Number(e.target.value))}
      />
      <div className="dy-read">
        <strong>
          {t('Start reading', '시작 측정값')} {fmt(sensor, 2)}%
        </strong>
        <span>
          {t('Spill', '넘침')} {fmt(spill)} L/s
        </span>
        <span>
          {t('Shortfall', '부족')} {fmt(short)} L/s
        </span>
        {!!trip && <strong>{t('Cutout', '차단')}</strong>}
      </div>
    </div>
  )
}
