import { useState, useMemo, useRef } from 'react'
import { download } from '../../core/project/actions'
import { Conditioning } from './Conditioning'
import { recording } from '../../core/dynamics/resample'
import { Instrument } from './Instrument'
import { table, standard, convert, exportSI, type Table } from '../../core/dynamics/instrument'
import { type Signal, analyze } from '../../core/dynamics/signals'
import { get, useT } from '../../stores/editor'
import { Cards, fmt, Plot, type View } from './common'
export function Signals({ c, r, change }: View) {
  const t = useT(),
    s = c.signal,
    patch = (p: Partial<typeof s>) => change({ signal: { ...s, ...p } })
  const [psd, setPSD] = useState(false),
    [error, warn] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const active = useMemo(() => s.external && s.record && recording(s), [s])
  const rate = active ? active.rate : c.rate
  const data = useMemo(
    () => analyze(active || { start: 0, rate: c.rate, samples: r.a }, s),
    [active, c.rate, r, s],
  )
  const [draft, stage] = useState<{ data: Table; file: string }>()
  const request = useRef(0)
  function apply(record: Signal) {
    stage(undefined)
    change({
      signal: { ...s, processing: undefined, record, external: true },
      validation: { ...c.validation, useCsv: true, lag: 0 },
    })
  }
  async function load(f: File) {
    const ticket = ++request.current
    warn(false)
    stage(undefined)
    try {
      if (f.size > 4000000) throw Error()
      const data = table(await f.text())
      if (ticket !== request.current || get().project.dynamics !== c || get().page !== 'dynamics') return
      if (data.columns.includes('t_s') && data.columns.includes('a_m_s2'))
        apply(convert(data, standard(f.name)))
      else stage({ data, file: f.name })
    } catch {
      if (ticket === request.current) warn(true)
    }
  }
  const source = s.record?.instrument
  return (
    <>
      <div className="dy-box">
        <div className="dy-row">
          <h3>{t('Acceleration', '가속도')} · m/s²</h3>
          <button aria-pressed={!active} onClick={() => patch({ external: false })}>
            {t('Simulation', '계산값')}
          </button>
          <button disabled={!s.record} aria-pressed={!!active} onClick={() => patch({ external: true })}>
            {t('Record', '입력 표본')}
          </button>
          <input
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
          <button onClick={() => file.current?.click()}>{t('Import CSV', 'CSV 입력')}</button>
          {s.record && (
            <button
              onClick={() =>
                change({
                  signal: { ...s, processing: undefined, record: undefined, external: false },
                  validation: { ...c.validation, useCsv: false, lag: 0 },
                })
              }
            >
              {t('Remove record', '표본 제거')}
            </button>
          )}
        </div>
        <div className="dy-split">
          <label>
            {t('Window', '창 함수')}
            <select
              value={s.window}
              onChange={(e) => patch({ window: e.target.value as typeof s.window })}
            >
              {['Rectangular', 'Hann', 'Hamming', 'Blackman'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Remove mean', '평균 제거')}
            <input
              type="checkbox"
              checked={s.center}
              onChange={(e) => patch({ center: e.target.checked })}
            />
          </label>
        </div>
        <small>
          {t('t_s, a_m_s2 or mapped columns', 't_s, a_m_s2 또는 장비 열 지정')} ·{' '}
          {t(
            '16–16,385 uniform samples, ≤4 MB. FFT uses the first',
            '등간격 표본 16~16,385개, 최대 4 MB. FFT 사용 표본',
          )}{' '}
          {data.n} / {active ? active.samples.length : r.a.length}
        </small>
        {error && (
          <div role="alert">
            {t(
              'Invalid columns, sample values or time intervals. Previous data retained.',
              '열 이름, 표본 값, 시간 간격을 확인하세요. 기존 데이터를 유지합니다.',
            )}
          </div>
        )}
      </div>
      {draft && <Instrument {...draft} apply={apply} cancel={() => stage(undefined)} />}
      {s.record && (
        <div className="dy-box">
          <div className="dy-row">
            <h3>{t('Source record', '원본 표본')}</h3>
            <button onClick={() => download('acceleration.csv', exportSI(s.record!))}>
              {t('Export SI', 'SI 내보내기')}
            </button>
          </div>
          <div className="dy-note">
            {source && (
              <>
                {source.file} · {source.time} ({source.clock}) · {source.axis} ({source.unit}) · (x −{' '}
                {source.zero}) × {source.scale}
                <br />
              </>
            )}
            t₀ {fmt(s.record.start, 6)} s · {fmt(s.record.rate, 5)} Hz · {s.record.samples.length}{' '}
            {t('samples', '표본')}
          </div>
        </div>
      )}
      {s.record && <Conditioning c={c} change={change} raw={s.record} />}
      <Cards
        items={[
          [
            t('Dominant AC peak', '주요 교류 피크'),
            data.peaks.length ? fmt(data.peaks[0].hz) + ' Hz' : '—',
          ],
          ['RMS', fmt(data.rms) + ' m/s²'],
          ['Δf', fmt(data.df) + ' Hz'],
          [t('Nyquist', '나이퀴스트'), fmt(rate / 2) + ' Hz'],
        ]}
      />
      <div className="dy-box">
        <div className="dy-row">
          <h3>{t('One-sided spectrum', '단측 스펙트럼')}</h3>
          <button aria-pressed={!psd} onClick={() => setPSD(false)}>
            {t('Amplitude', '진폭')}
          </button>
          <button aria-pressed={psd} onClick={() => setPSD(true)}>
            PSD
          </button>
          <button
            onClick={() =>
              download(
                'spectrum.csv',
                [
                  'Hz,amplitude_m_s2,PSD_m2_s4_per_Hz',
                  ...data.rows.map((p) => [p.hz, p.amp, p.psd].join(',')),
                ].join('\n'),
              )
            }
          >
            CSV
          </button>
        </div>
        <Plot
          xs={data.rows.map((p) => p.hz)}
          ys={data.rows.map((p) => (psd ? p.psd : p.amp))}
          xUnit="Hz"
          yUnit={psd ? '(m/s²)²/Hz' : 'm/s²'}
        />
        <small>
          ∑ PSD Δf = {fmt(data.integral, 6)} (m/s²)² ·{' '}
          {t('Window-weighted mean square', '창 함수 가중 평균제곱')}
        </small>
      </div>
      <div className="dy-box">
        <h3>{t('Local peaks and nearest model modes', '국소 피크와 가장 가까운 모델 모드')}</h3>
        <table>
          <thead>
            <tr>
              <th>Hz</th>
              <th>m/s²</th>
              <th>{t('Mode', '모드')} · Hz</th>
            </tr>
          </thead>
          <tbody>
            {data.peaks.map((p) => {
              const m = r.modal.reduce((a, b) => (Math.abs(a.hz - p.hz) < Math.abs(b.hz - p.hz) ? a : b))
              return (
                <tr key={p.hz}>
                  <td>{fmt(p.hz)}</td>
                  <td>{fmt(p.amp)}</td>
                  <td>
                    #{r.modal.indexOf(m) + 1} · {fmt(m.hz)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <small>
          {t(
            'Peaks may reflect the input, leakage or noise. Proximity alone does not identify a mode.',
            '가진, 누설 또는 잡음도 피크를 만듭니다. 주파수 차이만으로 모드를 판별할 수 없습니다.',
          )}
        </small>
      </div>
    </>
  )
}
