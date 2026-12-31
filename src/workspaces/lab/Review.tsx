import { auditHTML, loadAudit, saveAudit, holdoutNote } from '../../core/lab/audit'
import { useState, useRef } from 'react'
import { Download, FileText, Upload } from 'lucide-react'
import { useT, useEditor, get, edit } from '../../stores/editor'
import { bi, type Study, type Result } from '../../core/lab/model'
import { ledger, variations, labelFor, archive, documentHTML, restore } from '../../core/lab/review'
import { download } from '../../core/project/actions'
import { fmt } from '../dynamics/common'

export function ReviewActions({ study, r }: { study: Study; r?: Result }) {
  const t = useT(),
    { project, ko } = useEditor(),
    { lab } = project
  const audit = study.id === 75
  const file = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<{ state: 'invalid' | 'loaded'; snapshot: typeof lab }>()
  const notice = status?.snapshot === lab ? status.state : undefined
  async function open(f: File) {
    try {
      if (f.size > 1000000) throw Error()
      const raw = await f.text()
      const { values: inputs, sources } = audit
        ? loadAudit(study, raw)
        : { values: restore(study, raw), sources: lab.sources }
      if (get().project !== project || get().page !== 'lab') return
      edit({
        lab: {
          ...lab,
          sources: audit ? { intervals: lab.sources?.intervals, ...sources } : sources,
          values: { ...lab.values, ...inputs },
        },
      })
      setStatus({ state: 'loaded', snapshot: get().project.lab })
    } catch {
      setStatus({ state: 'invalid', snapshot: lab })
    }
  }
  return (
    <>
      <input
        type="file"
        accept=".json"
        hidden
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void open(f)
          e.target.value = ''
        }}
      />
      <button onClick={() => file.current?.click()}>
        <Upload />
        {t('Load review', '검토 불러오기')}
      </button>
      <button
        disabled={!r}
        onClick={() =>
          r &&
          download(
            audit ? 'site-audit.json' : 'plant-review.json',
            audit ? saveAudit(study, lab.values, lab.sources ?? {}, r) : archive(study, lab.values, r),
          )
        }
      >
        <Download />
        JSON
      </button>
      <button
        disabled={!r}
        className="dy-action"
        onClick={() =>
          r &&
          download(
            audit ? 'site-audit.html' : 'plant-review.html',
            (audit ? auditHTML : documentHTML)(study, lab.values, r, ko, project.name),
          )
        }
      >
        <FileText />
        HTML
      </button>
      {notice && (
        <div className="plant-notice" role={notice === 'invalid' ? 'alert' : 'status'}>
          {notice === 'invalid'
            ? t(
                audit
                  ? 'Invalid BARA site v1 inputs, sources or units. No changes applied.'
                  : 'Invalid BARA plant v1 file, units or inputs. No changes applied.',
                audit
                  ? '사업장 v1 파일의 자료, 단위와 입력을 확인하세요. 기존 값은 유지됩니다.'
                  : '설비 v1 파일 형식·단위·입력을 확인하세요. 기존 값은 유지됩니다.',
              )
            : t(
                'Inputs loaded and recalculated. Undo restores prior values.',
                '입력을 불러와 다시 계산했습니다. 실행 취소로 복원할 수 있습니다.',
              )}
          <button aria-label={t('Dismiss', '닫기')} onClick={() => setStatus(undefined)}>
            ×
          </button>
        </div>
      )}
    </>
  )
}
export function Audit({ data: a }: { data: NonNullable<Result['audit']> }) {
  const ko = useEditor((s) => s.ko),
    t = useT()
  return (
    <div className="dy-split">
      <div className="dy-box">
        <h3>{t('Day comparison', '하루 운전 비교')}</h3>
        <div className="dy-scroll">
          <table>
            <thead>
              <tr>
                <th>{t('Indicator', '지표')}</th>
                <th>{t('Model', '모델')}</th>
                <th>{t('Replay', '기록 재생')}</th>
              </tr>
            </thead>
            <tbody>
              {a.ledger.map(([name, u, x, y]) => (
                <tr key={name}>
                  <td>
                    {bi(name, ko)} · {u}
                  </td>
                  <td>{fmt(x, 2)}</td>
                  <td>{fmt(y, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="dy-box">
        <h3>{bi(a.source, ko)}</h3>
        <div className="dy-read">
          <strong>
            {t('Flagged hours ending', '오차 초과 종료 시각')} ·{' '}
            {a.flags.join(', ') || t('None', '없음')}
          </strong>
        </div>
        <div className="dy-scroll">
          <table>
            <tbody>
              {a.checks.map(([k, u, x]) => (
                <tr key={k}>
                  <td>{bi(k, ko)}</td>
                  <td>
                    {fmt(x, 3)} {u}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="dy-note">{bi(holdoutNote, ko)}</div>
      </div>
    </div>
  )
}
export function Review({ result }: { result: Result }) {
  const a = result.review!,
    t = useT(),
    ko = useEditor((s) => s.ko),
    label = (s: string) => bi(s, ko)
  const [i, show] = useState(17)
  const ceiling = Math.max(0.00001, ...result.rows.map((x) => x[2]))
  const row = result.rows[i],
    exceed = result.rows.filter((v) => v[9]).map((v) => v[0])
  return (
    <>
      <div className="dy-box">
        <div className="dy-row">
          <h3>{t('Thermal delivery', '열공급 이력')} · kW</h3>
          <small>{label(labelFor(a))}</small>
        </div>
        <div className="plant-bars">
          {result.rows.map((x, j) => (
            <button
              key={j}
              aria-pressed={i === j}
              aria-label={t('Hour ending ', '종료 시각 ') + x[0]}
              onClick={() => show(j)}
              onPointerEnter={() => show(j)}
            >
              <span style={{ height: (x[2] * 100) / ceiling + '%' }}>
                <i style={{ height: x[2] ? (100 * x[1]) / x[2] + '%' : 0 }} />
              </span>
              <small>{x[0]}</small>
            </button>
          ))}
        </div>
        <div className="dy-read">
          <span>
            {i}–{i + 1} h
          </span>
          <b>
            ● {t('Delivered', '공급')} {fmt(row[1])} kW
          </b>
          <strong>
            ● {t('Unmet', '미공급')} {fmt(row[3])} kW
          </strong>
          <span>
            {t('Storage', '저장량')} {fmt(row[8])} kWh
          </span>
        </div>
        <small>
          {t('Over target · hour ending', '목표 초과 · 종료 시각')}{' '}
          {exceed.join(', ') || t('None', '없음')}
        </small>
      </div>
      <div className="dy-split">
        <div className="dy-box">
          <h3>{t('Nominal day', '명목 운전일')}</h3>
          <div className="dy-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t('Metric', '지표')}</th>
                  <th>{t('Baseline', '기준')}</th>
                  <th>{t('Selected', '선택')}</th>
                </tr>
              </thead>
              <tbody>
                {ledger(a).map(([key, unit, before, after]) => (
                  <tr key={key}>
                    <td>
                      {label(key)} · {unit}
                    </td>
                    <td>{fmt(before, 2)}</td>
                    <td>{fmt(after, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="dy-box">
          <h3>{t('200 hypothetical days', '가상 200일의 분포')}</h3>
          <table>
            <tbody>
              {variations(a).map(([key, v, u]) => (
                <tr key={key}>
                  <td>{label(key)}</td>
                  <td>
                    {fmt(v, 2)} {u}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="dy-note">
            {t(
              'Sample frequencies depend on the assumed ranges. The estimate excludes actual service charges.',
              '가정한 변동 범위에 따라 표본 빈도가 달라집니다. 실제 요금 계약은 반영하지 않습니다.',
            )}
          </div>
        </div>
      </div>
    </>
  )
}
