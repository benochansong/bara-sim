import { type Result, bi } from '../../core/lab/model'
import { useEditor, useT } from '../../stores/editor'
import { fmt } from '../dynamics/common'
export function Targets({ checks }: { checks: NonNullable<Result['checks']> }) {
  const ko = useEditor((s) => s.ko),
    t = useT()
  return (
    <div className="dy-box">
      <h3>{t('Study targets · full record', '사용자 설정 목표 · 기록 전체')}</h3>
      <div className="dy-scroll">
        <table data-testid="targets">
          <thead>
            <tr>
              {[
                t('Metric', '지표'),
                t('Result', '계산값'),
                t('Limit', '기준'),
                t('First over · min', '최초 초과 · 분'),
                t('Review', '검토'),
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {checks.map((c) => (
              <tr key={c.label}>
                <td>
                  {bi(c.label, ko)} · {c.unit}
                </td>
                <td>{fmt(c.actual, 5)}</td>
                <td>{fmt(c.limit, 5)}</td>
                <td>{c.first || '—'}</td>
                <td style={{ color: c.pass ? '#4edab4' : '#ffad72' }}>
                  {c.pass ? t('Met', '충족') : t('Over', '초과')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
