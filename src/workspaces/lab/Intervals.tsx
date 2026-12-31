import { useRef, useState } from 'react'
import { get, useT, useEditor, edit } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { demoSeries, readSeries, seriesHeader, perDay } from '../../core/lab/sources'
export function Intervals() {
  const t = useT(),
    project = useEditor((s) => s.project),
    { lab } = project,
    raw = lab.sources?.intervals,
    a = raw ?? demoSeries
  const file = useRef<HTMLInputElement>(null),
    [error, warn] = useState(false)
  async function load(f?: File) {
    try {
      if (f && f.size > 500000) throw Error()
      const intervals = f ? readSeries(await f.text()) : undefined
      if (get().project !== project || get().page !== 'lab') return
      edit({ lab: { ...lab, sources: { ...lab.sources, intervals } } })
      warn(false)
    } catch {
      warn(true)
    }
  }
  return (
    <div className="dy-note">
      <b>
        {raw ? t('Imported series', '외부 시계열') : t('Synthetic series', '가상 시계열')} ·{' '}
        {a.length / perDay} d
      </b>
      <p>{t('5 min · base excludes heating and pumps', '5분 평균 · 열·급수 설비 제외')}</p>
      <input
        data-testid="intervals"
        type="file"
        hidden
        accept=".csv"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void load(f)
          e.target.value = ''
        }}
      />
      <div className="dy-row">
        <button onClick={() => file.current?.click()}>{t('Load series', '시계열 열기')}</button>
        <button onClick={() => download('intervals.csv', seriesHeader + '\r\n' + a.join('\r\n'))}>
          {t('Series CSV', '자료 CSV')}
        </button>
        {raw && <button onClick={() => void load()}>{t('Restore demo', '예제 복원')}</button>}
      </div>
      {error && (
        <p role="alert">
          {t(
            'Check 1–7 days at 5 min intervals, units and range',
            '1~7일, 5분 간격, 단위와 범위를 확인하세요',
          )}{' '}
          · {seriesHeader}
        </p>
      )}
    </div>
  )
}
