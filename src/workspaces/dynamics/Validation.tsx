import { useState, useMemo } from 'react'
import { useEditor, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { experiment } from '../../core/dynamics/model'
import { compare, align, reference, comparisonCSV } from '../../core/dynamics/validation'
import { htmlReport } from './report'
import { Cards, fmt, Num, Plot, type View } from './common'
export function Validation({ c, r, change, show }: View) {
  const title = useEditor((s) => s.project.name),
    t = useT(),
    v = c.validation
  const [failure, warn] = useState(false)
  const patch = (p: Partial<typeof v>) => change({ validation: { ...v, ...p } })
  const record = useMemo(() => {
    try {
      return reference(c)
    } catch {
      return null
    }
  }, [c])
  const d = useMemo(() => {
    try {
      return record && compare(r, record, v.lag)
    } catch {
      return null
    }
  }, [r, record, v.lag])
  function estimate() {
    if (!record) return
    try {
      const lag = align(r, record, v.lag)
      warn(false)
      patch({ lag })
    } catch {
      warn(true)
    }
  }
  const csv = c.signal.record
  function pin() {
    if (v.baseline && !confirm(t('Replace pinned simulation?', '고정한 계산 기준을 교체할까요?'))) return
    patch({ baseline: experiment.parse(c), useCsv: false, lag: 0 })
  }
  function saveJSON() {
    // Export just the chosen reference, never an unrelated imported record.
    const model = v.useCsv ? c : { ...c, signal: { ...c.signal, external: false, record: undefined } }
    download(
      'comparison.json',
      JSON.stringify({
        format: 'bara.dynamics.comparison',
        version: 1,
        title,
        units: { time: 's', acceleration: 'm/s²', lag: 'ms', rate: 'Hz' },
        model,
        reference: record,
        comparison: d,
      }),
    )
  }
  return (
    <>
      <div className="dy-box">
        <div className="dy-row">
          <h3>{t('Comparison reference', '비교 기준')}</h3>
          <button onClick={pin}>{t('Pin simulation', '계산값 고정')}</button>
          {v.baseline && (
            <button onClick={() => patch({ baseline: undefined, useCsv: !!csv, lag: 0 })}>
              {t('Remove baseline', '계산 기준 제거')}
            </button>
          )}
          <button onClick={() => show(2)}>{t('Manage CSV', 'CSV 관리')}</button>
        </div>
        <div className="dy-row">
          <button
            aria-pressed={!v.useCsv && !!v.baseline}
            disabled={!v.baseline}
            onClick={() => patch({ useCsv: false, lag: 0 })}
          >
            {t('Pinned simulation', '고정 계산값')}
          </button>
          <button
            aria-pressed={v.useCsv && !!csv}
            disabled={!csv}
            onClick={() => patch({ useCsv: true, lag: 0 })}
          >
            {t('Imported CSV', '불러온 CSV')}
          </button>
          {record && (
            <small>
              {fmt(record.rate)} Hz · t₀ = {fmt(record.start, 5)} s · N = {record.samples.length}
            </small>
          )}
        </div>
        {record && v.useCsv && (
          <div className="dy-note">
            {c.signal.processing
              ? 'FIR · ' + c.signal.processing.cutoff + ' Hz'
              : t('Original samples', '원본 표본')}
            {record.rate > c.rate && (!c.signal.processing || c.signal.processing.cutoff >= 0.5 * c.rate)
              ? t(
                  ' · Aliasing possible. Filter at the model rate in Signal analysis.',
                  ' · 주파수 접힘 가능성이 있습니다. 신호 분석에서 모델 표본율로 필터링하세요.',
                )
              : ''}
          </div>
        )}
        {record ? (
          <>
            <div className="dy-split">
              <Num
                label={t('Lag · ms', '지연 · ms')}
                value={v.lag}
                min={-1e6}
                max={1e6}
                onValue={(lag) => patch({ lag })}
              />
              <Num
                label={t('Target RMSE · m/s²', '목표 RMSE · m/s²')}
                value={v.goal}
                min={0}
                max={1e9}
                onValue={(goal) => patch({ goal })}
              />
            </div>
            <div className="dy-row">
              <button onClick={estimate}>{t('Estimate lag', '지연 추정')}</button>
              <button onClick={() => patch({ lag: 0 })}>{t('Zero lag', '지연 초기화')}</button>
              {d && (
                <>
                  <button onClick={() => download('aligned.csv', comparisonCSV(d))}>CSV</button>
                  <button onClick={saveJSON}>JSON</button>
                  <button
                    className="dy-action"
                    onClick={() => download('comparison.html', htmlReport(title, c, d, record, t))}
                  >
                    HTML
                  </button>
                </>
              )}
            </div>
            {failure && (
              <div role="alert">
                {t('Insufficient variation or common samples.', '변화량이나 공통 표본이 부족합니다.')}
              </div>
            )}
            <div className="dy-note">
              {t(
                'Relative time from each first sample. Residual = model(t) − reference(t + lag). A user target is for comparison only.',
                '각 첫 표본부터 상대 시간을 사용합니다. 잔차 = 모델(t) − 기준(t + 지연). 목표값은 비교용입니다.',
              )}
            </div>
          </>
        ) : (
          <div className="dy-note">
            {t(
              'Pin this response before editing the model, or import an acceleration CSV and select it above.',
              '모델을 변경하기 전에 계산값을 고정하거나 가속도 CSV를 불러와 위에서 선택하세요.',
            )}
          </div>
        )}
      </div>
      {d ? (
        <>
          <Cards
            items={[
              [t('RMSE · m/s²', 'RMSE · m/s²'), fmt(d.rmse, 5)],
              [t('Bias · m/s²', '평균 편차 · m/s²'), fmt(d.bias, 5)],
              [t('Max error · m/s²', '최대 오차 · m/s²'), fmt(d.max, 5)],
              [t('Correlation', '상관계수'), d.correlation === null ? '—' : fmt(d.correlation, 5)],
            ]}
          />
          <div className="dy-box">
            <div className="dy-row">
              <h3>
                {t('Model / reference', '모델 / 기준')} · {fmt(d.time[0])}–{fmt(d.time.at(-1)!)} s · N ={' '}
                {d.n}
              </h3>
              <b className={d.rmse <= v.goal ? 'green' : ''}>
                {d.rmse <= v.goal ? t('Within target', '목표 이내') : t('Above target', '목표 초과')}
              </b>
              <small>RMSE / RMS = {d.normalized === null ? '—' : fmt(d.normalized, 5)}</small>
            </div>
            <Plot xs={d.time} ys={d.model} second={d.record} xUnit="s" yUnit="m/s²" />
          </div>
          <div className="dy-box">
            <h3>{t('Residual', '잔차')}</h3>
            <Plot xs={d.time} ys={d.residual} xUnit="s" yUnit="m/s²" />
          </div>
        </>
      ) : (
        record && (
          <div className="dy-box" role="alert">
            {t(
              'Fewer than 16 common samples. Adjust lag.',
              '공통 구간이 16개 표본보다 짧습니다. 지연을 조정하세요.',
            )}
          </div>
        )
      )}
    </>
  )
}
