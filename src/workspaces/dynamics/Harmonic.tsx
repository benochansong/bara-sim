import { useState } from 'react'
import { useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { sweep } from '../../core/dynamics/harmonic'
import { Cards, fmt, Num, Plot, type View } from './common'

export function Harmonic({ c, r, change, show }: View) {
  const t = useT(),
    h = c.harmonic,
    patch = (p: Partial<typeof h>) => change({ harmonic: { ...h, ...p } })
  const [phase, setPhase] = useState(false)
  let result
  try {
    result = sweep(c, r.modal)
  } catch {
    result = null
  }
  const { base } = h,
    best = result?.best,
    rows = result?.rows ?? [],
    units = base ? '1' : 'µm/N',
    k = base ? 1 : 1e6
  const send = best && best.hz >= 0.01 && best.hz * 12 <= 2048
  const bands: string[] = []
  if (base)
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].gain >= 1) continue
      const first = i
      while (i + 1 < rows.length && rows[i + 1].gain < 1) i++
      bands.push(fmt(rows[first].hz) + '–' + fmt(rows[i].hz) + ' Hz')
    }
  return (
    <>
      <div className="dy-box">
        <div className="dy-row">
          <h3>{t('Steady harmonic sweep', '정상 조화 응답')}</h3>
          <button aria-pressed={!base} onClick={() => patch({ base: false })}>
            {t('Point force', '집중력')}
          </button>
          <button aria-pressed={base} onClick={() => patch({ base: true })}>
            {t('Base motion', '기초 변위')}
          </button>
        </div>
        <div className="dy-split">
          <div>
            <Num
              label={t('Start · Hz', '시작 · Hz')}
              value={h.start}
              min={0}
              max={1000}
              onValue={(start) => patch({ start })}
            />
            <Num
              label={t('End · Hz', '종료 · Hz')}
              value={h.end}
              min={0.01}
              max={1000}
              onValue={(end) => patch({ end })}
            />
          </div>
          <div>
            {base ? (
              <Num
                label={t('Base · mm', '기초 · mm')}
                value={h.travel}
                min={1e-6}
                max={1000}
                onValue={(travel) => patch({ travel })}
              />
            ) : (
              <Num
                label={t('Force · N', '힘 · N')}
                value={h.amplitude}
                min={1e-6}
                max={1e6}
                onValue={(amplitude) => patch({ amplitude })}
              />
            )}
            <label>
              {t('Grid points', '주파수 점 수')}
              <select
                value={h.points}
                onChange={(e) => patch({ points: Number(e.target.value) as typeof h.points })}
              >
                {[121, 481, 1921].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <small>
          {t(
            'Separate input amplitude · uniform sweep plus natural frequencies',
            '별도 가진 크기 · 균등 간격 및 고유주파수 추가',
          )}
        </small>
      </div>
      {best ? (
        <>
          <Cards
            items={[
              [t('Sampled peak', '표본 최대점'), fmt(best.hz) + ' Hz'],
              [
                base ? t('Transmissibility', '전달률') : t('Compliance', '유연도'),
                fmt(best.gain * k) + ' ' + units,
              ],
              [t('Motion at peak', '최대점 변위'), fmt(best.x * 1000) + ' mm'],
              [t('Acceleration there', '해당 가속도'), fmt(best.a) + ' m/s²'],
            ]}
          />
          <div className="dy-box">
            <div className="dy-row">
              <h3>
                m{c.sensor + 1} · {t('Frequency response', '주파수 응답')}
              </h3>
              <button aria-pressed={!phase} onClick={() => setPhase(false)}>
                {t('Magnitude', '크기')}
              </button>
              <button aria-pressed={phase} onClick={() => setPhase(true)}>
                {t('Phase', '위상')}
              </button>
              <button
                onClick={() =>
                  download(
                    'harmonic.csv',
                    [
                      'Hz,' + (base ? 'ratio' : 'm_per_N') + ',deg,m,m_s2',
                      ...rows.map((p) => [p.hz, p.gain, p.phase, p.x, p.a].join(',')),
                    ].join('\n'),
                  )
                }
              >
                CSV
              </button>
            </div>
            <Plot
              xs={rows.map((p) => p.hz)}
              ys={rows.map((p) => (phase ? p.phase : p.gain * k))}
              xUnit="Hz"
              yUnit={phase ? '°' : units}
            />
            <div className="dy-note">
              {base
                ? t('Sampled isolation bands (ratio < 1)', '전달률 1 미만 표본 구간') +
                  ' · ' +
                  (bands.join(', ') || '—')
                : t(
                    'Time response starts from rest. A transient precedes steady motion. Sampling is raised if needed.',
                    '시간 응답은 정지 상태에서 시작해 초기 과도를 포함합니다. 필요하면 표본율을 높입니다.',
                  )}
            </div>
            {!base && (
              <button
                disabled={!send}
                className="dy-action"
                onClick={() => {
                  change({
                    drive: 'sine',
                    force: h.amplitude,
                    frequency: best.hz,
                    rate: best.hz * 12 <= c.rate ? c.rate : 2048,
                  })
                  show(0)
                }}
              >
                {t('Use peak in time response', '피크로 시간 응답 계산')}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="dy-box" role="alert">
          {h.start >= h.end
            ? t('End must exceed start.', '종료 주파수가 시작보다 커야 합니다.')
            : t(
                'Undamped pole in band. Add damping or change range.',
                '무감쇠 극점이 있습니다. 감쇠비 또는 범위를 조정하세요.',
              )}
        </div>
      )}
    </>
  )
}
