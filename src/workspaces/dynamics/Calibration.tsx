import { useEffect, useState } from 'react'
import { get, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { updated, type CalibrationResult } from '../../core/dynamics/calibration'
import { Cards, Num, Plot, fmt, type View } from './common'

type Message = { progress: number } | { issue: string } | { result: CalibrationResult }
export function Calibration({ c, change, show }: View) {
  const t = useT(),
    settings = c.calibration,
    v = c.validation
  const [running, run] = useState(false),
    [progress, update] = useState(0),
    [result, receive] = useState<CalibrationResult>(),
    [error, warn] = useState('')
  const [original, showOriginal] = useState(false)
  const input = v.useCsv ? c.signal.record : v.baseline
  const source = v.useCsv
    ? t('Imported CSV', '불러온 CSV') + (c.signal.processing ? ' · FIR' : '')
    : t('Pinned simulation', '고정 계산값')
  const valid = settings.hi > settings.lo && settings.z1 > settings.z0
  function number(k: keyof typeof settings, label: string, min: number, max: number) {
    return (
      <Num
        label={label}
        min={min}
        max={max}
        value={settings[k]}
        onValue={(x) => change({ calibration: { ...settings, [k]: x } })}
      />
    )
  }
  useEffect(() => {
    if (!running) return
    let worker: Worker | undefined,
      live = true
    const fail = (reason: string) => {
      if (live) {
        run(false)
        warn(reason)
      }
    }
    const timer = setTimeout(() => fail('TIMEOUT'), 30000)
    try {
      worker = new Worker(new URL('../../core/dynamics/calibrate.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = ({ data }: MessageEvent<Message>) => {
        if (!live || get().project.dynamics !== c || get().page !== 'dynamics') return
        if ('progress' in data) update(data.progress)
        else if ('issue' in data) fail(data.issue)
        else {
          receive(data.result)
          run(false)
        }
      }
      worker.onerror = (e) => {
        e.preventDefault()
        fail('WORKER')
      }
      worker.postMessage(c)
    } catch {
      fail('WORKER')
    }
    return () => {
      live = false
      worker?.terminate()
      clearTimeout(timer)
    }
  }, [running, c])
  const k = c.stages[c.sensor].stiffness
  const label =
    error === 'FLAT'
      ? t(
          'Reference does not vary in the fitting interval.',
          '보정 구간에서 기준 신호가 변하지 않습니다.',
        )
      : error === 'OVERLAP'
        ? t(
            'At least 32 samples are required in each interval.',
            '각 구간에 표본이 32개 이상 필요합니다.',
          )
        : error === 'TIMEOUT'
          ? t(
              'Stopped after 30 seconds. Reduce the record length.',
              '30초 후 중단했습니다. 기록 길이를 줄이세요.',
            )
          : t(
              'No usable model. Check bounds, sampling rate and input.',
              '유효한 모델이 없습니다. 범위, 표본율 및 입력을 확인하세요.',
            )
  return (
    <>
      <div className="dy-box">
        <div className="dy-row">
          <h3>
            {t('Model calibration', '모델 보정')} · k{c.sensor + 1}
          </h3>
          <button onClick={() => show(5)}>{t('Choose reference', '기준 선택')}</button>
        </div>
        {input ? (
          <small>
            {source} · {t('Fixed lag', '고정 지연')} {fmt(v.lag)} ms · k{c.sensor + 1} = {fmt(k)} N/m · ζ
            = {fmt(c.damping, 5)}
          </small>
        ) : (
          <p>
            {t(
              'Pin a simulation in Compare or import a record, then adjust the model before fitting.',
              '응답 비교에서 기준을 고정하거나 표본을 가져온 뒤 모델을 변경하고 보정하세요.',
            )}
          </p>
        )}
        <div className="dy-split">
          <div>
            {number('lo', t('Min stiffness ×', '강성 최소 배율'), 0.1, 5)}
            {number('hi', t('Max stiffness ×', '강성 최대 배율'), 0.1, 5)}
          </div>
          <div>
            {number('z0', t('Min ζ', '최소 ζ'), 0, 0.99)}
            {number('z1', t('Max ζ', '최대 ζ'), 0, 0.99)}
          </div>
        </div>
        <div className="dy-row">
          {number('percent', t('Fit interval · %', '앞쪽 보정 구간 · %'), 40, 85)}
          {running ? (
            <button onClick={() => run(false)}>
              {t('Cancel', '취소')} · {Math.round(progress * 100)}%
            </button>
          ) : (
            <button
              className="dy-action"
              disabled={!input || !valid}
              onClick={() => {
                update(0)
                warn('')
                receive(undefined)
                run(true)
              }}
            >
              {t('Fit model', '보정 실행')}
            </button>
          )}
        </div>
        {!valid && (
          <span role="alert">
            {t('Each upper bound must exceed its lower bound.', '최대값은 최소값보다 커야 합니다.')}
          </span>
        )}
        {error && <p role="alert">{label}</p>}
        <div className="dy-note">
          {t(
            'The search uses only the first interval. The remainder checks the proposed fit on the same record. Verify excitation and alignment before fitting.',
            '앞쪽 보정 구간만 탐색에 사용합니다. 같은 기록의 뒷부분으로 보정안을 검토합니다. 가진 조건과 정렬을 먼저 확인하세요.',
          )}
        </div>
      </div>
      {result && (
        <>
          <Cards
            items={[
              [t('Proposed k · N/m', '제안 강성 · N/m'), fmt(k * result.best.ratio, 5)],
              ['ζ', fmt(result.best.zeta, 6)],
              [t('Evaluated', '계산한 후보'), String(result.trials.length)],
              [t('Skipped', '제외된 후보'), String(result.skipped)],
            ]}
          />
          <div className="dy-box">
            <div className="dy-row">
              <h3>RMSE · m/s²</h3>
              <button
                onClick={() =>
                  download(
                    'calibration.csv',
                    [
                      'stiffness_N_m,ratio,damping,training_rmse_m_s2',
                      ...result.trials.map((a) => [k * a.ratio, a.ratio, a.zeta, a.rmse].join(',')),
                    ].join('\n'),
                  )
                }
              >
                CSV
              </button>
              <button
                disabled={!result.improved}
                className="dy-action"
                onClick={() => {
                  const { stages, damping } = updated(c, result.best.ratio, result.best.zeta)
                  change({ stages, damping })
                  show(5)
                }}
              >
                {t('Apply fit', '보정 적용')}
              </button>
            </div>
            <div className="dy-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t('Interval', '구간')}</th>
                    <th>s</th>
                    <th>N</th>
                    <th>{t('Before', '이전')}</th>
                    <th>{t('After', '이후')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(['train', 'test'] as const).map((key) => {
                    const training = key === 'train',
                      start = training ? 0 : result.split,
                      end = training ? result.split : result.time.length
                    return (
                      <tr key={key}>
                        <td>{training ? t('Fit', '보정') : t('Holdout', '검증')}</td>
                        <td>
                          {fmt(result.time[start])}–{fmt(result.time[end - 1])}
                        </td>
                        <td>{end - start}</td>
                        <td>{fmt(result.before[key], 6)}</td>
                        <td>{fmt(result.after[key], 6)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="dy-note">
              <b className={result.improved ? 'green' : ''}>
                {result.improved
                  ? t('Both intervals improved', '두 구간 모두 개선')
                  : t(
                      'No joint improvement. Apply disabled.',
                      '두 구간이 모두 개선되지 않아 적용할 수 없습니다.',
                    )}
              </b>
              {result.boundary && (
                <p role="alert">
                  {t(
                    'Optimum on search boundary. Review bounds.',
                    '최적 후보가 탐색 경계에 있습니다. 범위를 다시 확인하세요.',
                  )}
                </p>
              )}
            </div>
          </div>
          <div className="dy-box">
            <div className="dy-row">
              <h3>{t('Model / reference', '모델 / 기준')}</h3>
              <button aria-pressed={original} onClick={() => showOriginal(true)}>
                {t('Before fit', '보정 전')}
              </button>
              <button aria-pressed={!original} onClick={() => showOriginal(false)}>
                {t('After fit', '보정 후')}
              </button>
            </div>
            <Plot
              xs={result.time}
              ys={original ? result.baseline : result.fit}
              second={result.record}
              xUnit="s"
              yUnit="m/s²"
            />
          </div>
        </>
      )}
    </>
  )
}
