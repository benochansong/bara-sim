import { useMemo } from 'react'
import { download } from '../../core/project/actions'
import { recording } from '../../core/dynamics/resample'
import { estimate, decayCSV } from '../../core/dynamics/decay'
import { useT } from '../../stores/editor'
import { Cards, Plot, Num, fmt, type View } from './common'

export function Decay({ c, r, change, show }: View) {
  const t = useT(),
    s = c.signal,
    d = c.decay
  const fromCSV = s.external && !!s.record
  const data = useMemo(
    () => (fromCSV ? recording(s) : { start: 0, samples: r.a, rate: c.rate }),
    [fromCSV, s, r, c.rate],
  )
  const patch = (p: Partial<typeof d>) => change({ decay: { ...d, ...p } })
  const start = !fromCSV && c.drive === 'pulse' ? Math.max(c.pulse, d.start) : d.start
  const duration = (data.samples.length - 1) / data.rate
  const trace = data.samples.slice(
    Math.ceil(start * data.rate),
    d.end > 0 ? Math.floor(d.end * data.rate) + 1 : undefined,
  )
  let e, message
  if (!fromCSV && c.drive === 'sine')
    message = t(
      'Sustained forcing. Select a release, pulse or free-decay CSV.',
      '지속 가진입니다. 초기 변위 방출, 펄스 또는 자유감쇠 CSV를 선택하세요.',
    )
  else
    try {
      e = estimate(data, { ...d, start })
    } catch (err) {
      message =
        err instanceof Error && err.message === 'RANGE'
          ? t('Check the start and end times.', '시작 및 종료 시각을 확인하세요.')
          : t(
              'Need four clear peak pairs above threshold. Check signal and interval.',
              '하한 이상인 선명한 극값 쌍이 4개 이상 필요합니다. 신호와 구간을 확인하세요.',
            )
    }
  return (
    <>
      <div className="dy-box">
        <div className="dy-row">
          <h3>
            {t('Free decay', '자유감쇠')} · {fmt(data.rate)} Hz
          </h3>
          <button aria-pressed={!fromCSV} onClick={() => change({ signal: { ...s, external: false } })}>
            {t('Simulation', '계산값')}
          </button>
          <button
            disabled={!s.record}
            aria-pressed={fromCSV}
            onClick={() => change({ signal: { ...s, external: true } })}
          >
            {t('Record', '입력 표본')}
          </button>
        </div>
        <small>
          {fromCSV
            ? (s.record?.instrument?.axis ?? 'CSV') + (s.processing ? ' · FIR' : '')
            : 'm' + (c.sensor + 1)}{' '}
          · {t('Relative time', '상대 시간')} {fmt(start)} – {fmt(d.end || duration, 6)} s
        </small>
        <div className="dy-split">
          <div>
            <Num
              label={t('Start · s', '시작 · s')}
              min={0}
              max={2e6}
              value={d.start}
              onValue={(start) => patch({ start })}
            />
            <Num
              label={t('End · s (0 = last)', '종료 · s (0 = 끝)')}
              min={0}
              max={2e6}
              value={d.end}
              onValue={(end) => patch({ end })}
            />
          </div>
          <div>
            <Num
              label={t('Amplitude floor · %', '최저 진폭 · %')}
              min={0.01}
              max={90}
              value={d.floor}
              onValue={(floor) => patch({ floor })}
            />
            <small>
              {t(
                'Use a single-mode free response. For pulses, fitting starts after the load.',
                '단일 모드 자유 응답을 사용하세요. 펄스 하중은 종료 이후부터 추정합니다.',
              )}
            </small>
          </div>
        </div>
        {message && (
          <div className="dy-note" role="alert">
            {message}
          </div>
        )}
      </div>
      {e && (
        <>
          <Cards
            items={[
              [t('Damping ratio ζ', '감쇠비 ζ'), e.accepted ? fmt(e.zeta, 6) : '—'],
              [t('Natural frequency', '고유주파수'), e.accepted ? fmt(e.natural) + ' Hz' : '—'],
              [t('Damped frequency', '감쇠 진동수'), fmt(e.damped) + ' Hz'],
              [t('Log decrement δ', '로그 감쇠율 δ'), fmt(e.delta, 5)],
            ]}
          />
          <div className="dy-box">
            <div className="dy-row">
              <h3>{t('Amplitude and exponential fit', '진폭과 지수 적합')}</h3>
              <button onClick={() => download('decay.csv', decayCSV(e))}>CSV</button>
              <button
                className="dy-action"
                disabled={!e.accepted}
                onClick={() => {
                  change({ damping: e.zeta })
                  show(0)
                }}
              >
                {t('Apply damping', '감쇠비 적용')}
              </button>
            </div>
            <div className="dy-note">
              {e.accepted ? (
                <b className="green">{t('Consistent decay', '일관된 감쇠')}</b>
              ) : (
                <span role="alert">
                  {e.issue === 'SPARSE'
                    ? t('Fewer than 12 samples per period.', '주기당 표본이 12개 미만입니다.')
                    : e.issue === 'GROWING'
                      ? t('No measurable decay.', '뚜렷한 감소가 없습니다.')
                      : t(
                          'Irregular periods or poor fit. Check for mixed modes and noise.',
                          '주기 편차나 적합 오차가 큽니다. 혼합 모드와 잡음을 확인하세요.',
                        )}
                </span>
              )}{' '}
              · R² {fmt(e.r2, 5)} · {t('Period deviation', '주기 편차')} {fmt(100 * e.jitter)}% · N ={' '}
              {e.rows.length}
            </div>
            <Plot
              xs={e.rows.map((p) => p.time)}
              ys={e.rows.map((p) => p.amplitude)}
              second={e.rows.map((p) => p.predicted)}
              xUnit="s"
              yUnit="m/s²"
            />
            <small>
              {t(
                'Applying replaces the common damping ratio of all modes. Use Undo to restore.',
                '적용하면 모든 모드의 공통 감쇠비가 바뀝니다. 실행 취소로 복원할 수 있습니다.',
              )}
            </small>
          </div>
        </>
      )}
      {trace.length > 1 && (
        <div className="dy-box">
          <h3>{t('Acceleration trace', '가속도 이력')}</h3>
          <Plot
            xs={trace.map((_, i) => (i + Math.ceil(start * data.rate)) / data.rate)}
            ys={trace}
            xUnit="s"
            yUnit="m/s²"
          />
        </div>
      )}
      {e && (
        <div className="dy-box">
          <h3>{t('Extrema and residuals', '극값과 잔차')} · m/s²</h3>
          <div className="dy-scroll">
            <table>
              <thead>
                <tr>
                  {['t₁ (s)', 'a₁', 't₂ (s)', 'a₂', t('Amplitude', '진폭'), t('Residual', '잔차')].map(
                    (h) => (
                      <th key={h}>{h}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {e.rows.map((p) => (
                  <tr key={p.time}>
                    {[
                      p.first.time,
                      p.first.value,
                      p.second.time,
                      p.second.value,
                      p.amplitude,
                      p.residual,
                    ].map((x, j) => (
                      <td key={j}>{fmt(x, 5)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
