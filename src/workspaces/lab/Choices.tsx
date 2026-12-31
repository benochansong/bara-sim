import { useT } from '../../stores/editor'
import { fmt } from '../dynamics/common'
export function Choices({
  rows,
  apply,
}: {
  rows: number[][]
  apply: (lead: number, water: number) => void
}) {
  const t = useT()
  return (
    <div className="dy-box" data-testid="plans">
      <h3>{t('Apply a plan to study 85', '85번에서 운전안 검토')}</h3>
      <small>
        {t('◆ Frontier · lower costs are preferred', '◆ 비지배 후보 · 두 비용이 낮을수록 유리합니다')}
      </small>
      <div className="dy-scroll">
        <table>
          <thead>
            <tr>
              {[
                t('Plan', '운전안'),
                t('Lead', '준비'),
                t('Priority', '우선'),
                t('Bill', '순요금') + ' ₩',
                t('Max shortage cost', '최대 부족 비용') + ' ₩',
                t('Max score', '최대 총점') + ' ₩',
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([id, bill, gap, front, lead, water, score]) => (
              <tr key={id}>
                <td>
                  <button className={front ? 'dy-action' : ''} onClick={() => apply(lead, water)}>
                    {front ? '◆ ' : ''}#{id} →
                  </button>
                </td>
                <td>{lead} min</td>
                <td>{water ? t('Water', '급수') : t('Heat', '열')}</td>
                {[bill, gap, score].map((v, i) => (
                  <td key={i}>{fmt(v, 2)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
