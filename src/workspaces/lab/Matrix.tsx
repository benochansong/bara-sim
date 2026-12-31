import { useT } from '../../stores/editor'
import { fmt } from '../dynamics/common'
export function Matrix({
  rows,
  apply,
}: {
  rows: number[][]
  apply: (capacity: number, hold: number) => void
}) {
  const t = useT(),
    axis = (i: number) => [...new Set(rows.map((r) => r[i]))].sort((a, b) => a - b)
  const holds = axis(3)
  return (
    <div className="dy-box">
      <div className="dy-row">
        <h3>{t('Capacity × hold', '용량 × 보존율')}</h3>
        <small>✓ {t('Within target', '허용량 이내')}</small>
      </div>
      <small>
        {t(
          'Worst priority gap in kWh · choose a pair to inspect its windows',
          '최대 우선 미공급량(kWh) · 칸을 누르면 시각별 결과로 이동합니다',
        )}
      </small>
      <div className="dy-scroll matrix">
        <table>
          <thead>
            <tr>
              <th>kWh</th>
              {holds.map((h) => (
                <th key={h}>{fmt(h)}%</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {axis(2).map((c) => (
              <tr key={c}>
                <th scope="row">{fmt(c)}</th>
                {holds.map((h) => {
                  const row = rows.find((r) => r[2] === c && r[3] === h)!
                  const description =
                    c +
                    ' kWh / ' +
                    h +
                    '% · ' +
                    fmt(row[1]) +
                    ' kWh · ' +
                    t('Start', '시작') +
                    ' ' +
                    row[4] +
                    ' h'
                  return (
                    <td key={h}>
                      <button
                        aria-label={description}
                        title={description}
                        className={row[5] ? 'pass' : ''}
                        onClick={() => apply(c, h)}
                      >
                        {row[5] ? '✓ ' : ''}
                        {fmt(row[1], 2)}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
