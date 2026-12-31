import { useEditor, useT } from '../../stores/editor'
import { bi, type ReportTable } from '../../core/lab/model'
import { precision, provenance } from '../../core/lab/publication'
export function ReportTables({ tables }: { tables: ReportTable[] }) {
  const ko = useEditor((s) => s.ko),
    data = useEditor((s) => s.project.lab.sources),
    t = useT()
  return (
    <>
      <div className="dy-note">
        {provenance(data ?? {}, ko)} ·{' '}
        {t(
          'Prepared plan · one scheduled outage. Time in minutes from start.',
          '준비 운전 · 단일 정전 계획. 시각은 시작부터 경과한 분입니다.',
        )}
      </div>
      {tables.map(({ title, headers, rows }) => (
        <div key={title} className="dy-box">
          <h3>{bi(title, ko)}</h3>
          {rows.length ? (
            <div className="dy-scroll">
              <table>
                <thead>
                  <tr>
                    {headers.map((k, i) => (
                      <th key={i}>{bi(k, ko)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{typeof v === 'number' ? precision(v) : bi(v, ko)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <small>{t('No events', '발생 구간 없음')}</small>
          )}
        </div>
      ))}
    </>
  )
}
