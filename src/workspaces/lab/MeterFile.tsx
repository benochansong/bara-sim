import { useState, useRef } from 'react'
import { get, useEditor, edit, useT } from '../../stores/editor'
import { meterHeader, readMeter, demoMeter } from '../../core/lab/sources'
import { download } from '../../core/project/actions'
export function MeterFile() {
  const project = useEditor((s) => s.project),
    { lab } = project,
    t = useT(),
    meter = lab.sources?.meter
  const ref = useRef<HTMLInputElement>(null),
    [error, set] = useState(false)
  async function load(f?: File) {
    try {
      if (f && f.size > 100000) throw Error()
      const rows = f ? readMeter(await f.text()) : undefined
      if (get().project !== project || get().page !== 'lab') return
      edit({ lab: { ...lab, sources: { ...lab.sources, meter: rows } } })
      set(false)
    } catch {
      set(true)
    }
  }
  return (
    <div className="dy-note">
      <b>
        {meter
          ? t('Imported meter data', '외부 전력 기록')
          : t('Synthetic meter data', '가상 전력 기록')}
      </b>
      <p>{meterHeader}</p>
      <input
        data-testid="meter"
        type="file"
        hidden
        accept=".csv"
        ref={ref}
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void load(f)
          e.target.value = ''
        }}
      />
      <div className="dy-row">
        <button onClick={() => ref.current?.click()}>{t('Load readings', '기록 열기')}</button>
        <button
          onClick={() => download('meter.csv', meterHeader + '\r\n' + (meter ?? demoMeter).join('\r\n'))}
        >
          {t('Meter CSV', '기록 CSV')}
        </button>
        {meter && (
          <button onClick={() => void load()}>{t('Use synthetic data', '가상 기록 복원')}</button>
        )}
      </div>
      {error && (
        <p role="alert">
          {t(
            'Check header, hours 1–24 and values from 0 to 100000 kW.',
            '헤더, 1~24시 순서와 0~100000 kW 범위를 확인하세요.',
          )}
        </p>
      )}
    </div>
  )
}
