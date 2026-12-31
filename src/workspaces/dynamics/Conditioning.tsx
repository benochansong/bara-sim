import { useMemo, useState } from 'react'
import type { Signal } from '../../core/dynamics/signals'
import { resample, parameters } from '../../core/dynamics/resample'
import { exportSI } from '../../core/dynamics/instrument'
import { download } from '../../core/project/actions'
import { useT } from '../../stores/editor'
import { type Inputs, fmt, Plot } from './common'
export function Conditioning({ c, raw, change }: Inputs & { raw: Signal }) {
  const t = useT(),
    s = c.signal
  const [opened, open] = useState(false)
  const [rate, setRate] = useState(String(s.processing?.rate ?? c.rate))
  const [cutoff, setCut] = useState(String(s.processing?.cutoff ?? 0.4 * Math.min(c.rate, raw.rate)))
  const band = { rate: +rate, cutoff: +cutoff }
  const { valid, size, radius } = parameters(raw, band)
  const preview = useMemo(
    () => (opened && valid ? resample(raw, { rate: +rate, cutoff: +cutoff }) : undefined),
    [rate, cutoff, valid, raw, opened],
  )
  const xs = preview?.samples.map((_, i) => i / preview.rate) ?? []
  const source = xs.map((x) => {
    const p = x * raw.rate,
      k = Math.min(Math.floor(p), raw.samples.length - 1)
    return raw.samples[k] + (p - k) * ((raw.samples[k + 1] ?? raw.samples[k]) - raw.samples[k])
  })
  function apply(processing?: typeof band) {
    change({
      signal: { ...s, processing, external: true },
      validation: { ...c.validation, useCsv: true, lag: 0 },
    })
  }
  return (
    <div className="dy-box">
      <div className="dy-row">
        <h3>{t('Sample conditioning', '표본 처리')}</h3>
        {s.processing ? (
          <>
            <span className="green">
              FIR · {fmt(s.processing.cutoff)} Hz · {fmt(raw.rate)} → {fmt(s.processing.rate)} Hz
            </span>
            <button onClick={() => download('filtered.csv', exportSI(resample(raw, s.processing!)))}>
              {t('Filtered CSV', '필터 CSV')}
            </button>
            <button onClick={() => apply()}>{t('Use raw data', '원본 복원')}</button>
          </>
        ) : (
          <small>{t('Original samples', '원본 표본')}</small>
        )}
        <button aria-expanded={opened} onClick={() => open(!opened)}>
          {opened ? t('Close preview', '미리보기 닫기') : t('Resample', '표본율 변환')}
        </button>
      </div>
      {opened && (
        <>
          <div className="dy-split">
            <label>
              {t('Output rate · Hz', '출력 표본율 · Hz')}
              <input type="number" step="any" value={rate} onChange={(e) => setRate(e.target.value)} />
            </label>
            <label>
              {t('Low pass · Hz', '차단 주파수 · Hz')}
              <input type="number" step="any" value={cutoff} onChange={(e) => setCut(e.target.value)} />
            </label>
          </div>
          <div className="dy-row">
            <button
              onClick={() => {
                setRate(String(c.rate))
                setCut(String(0.4 * Math.min(c.rate, raw.rate)))
              }}
            >
              {t('Match model', '모델과 맞추기')} · {c.rate} Hz
            </button>
            <button disabled={!preview} className="dy-action" onClick={() => apply(band)}>
              {t('Apply filter', '필터 적용')}
            </button>
          </div>
          {preview ? (
            <>
              <div className="dy-note">
                {t(
                  'Green · unfiltered interpolation / orange · filtered preview',
                  '녹색 · 필터 전 선형 보간 / 주황 · 필터 미리보기',
                )}{' '}
                · N = {size} · {2 * radius + 1} {t('taps max, reflected edges', '탭 이하, 양 끝 반사')}
              </div>
              <Plot xs={xs} ys={source} second={preview.samples} xUnit="s" yUnit="m/s²" />
              <small>
                {t(
                  'Applies to FFT and comparison. Raw samples are retained.',
                  'FFT와 비교에 사용합니다. 원본 표본은 보존합니다.',
                )}
              </small>
            </>
          ) : (
            <p role="alert">
              {t(
                'Cutoff must not exceed 45% of either rate. Use 16–16,385 output samples and enough input for the filter.',
                '차단 주파수는 양쪽 표본율 각각의 45% 이하여야 합니다. 출력 16~16,385개 및 필터 길이 이상의 원본이 필요합니다.',
              )}
            </p>
          )}
        </>
      )}
    </div>
  )
}
