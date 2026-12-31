import { useMemo, useState } from 'react'
import { useT } from '../../stores/editor'
import { convert, standard, type Mapping, type Table } from '../../core/dynamics/instrument'
import type { Signal } from '../../core/dynamics/signals'
import { fmt } from './common'
export function Instrument({
  data,
  file,
  apply,
  cancel,
}: {
  data: Table
  file: string
  apply: (s: Signal) => void
  cancel: () => void
}) {
  const t = useT()
  const [m, setMapping] = useState<Mapping>({
    ...standard(file),
    time: data.columns[0],
    axis: data.columns[1],
  })
  const preview = useMemo(() => {
    try {
      return convert(data, m)
    } catch {
      return null
    }
  }, [m, data])
  function option(key: 'time' | 'axis' | 'clock' | 'unit', label: string, values: string[]) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={m[key]}
          onChange={(e) => setMapping({ ...m, [key]: e.target.value })}
        >
          {values.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <div className="dy-box">
      <h3>{t('Map instrument columns', '장비 열 지정')}</h3>
      <div className="dy-scroll">
        <table>
          <thead>
            <tr>
              {data.columns.map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.slice(0, 3).map((row, i) => (
              <tr key={i}>
                {row.map((x, j) => (
                  <td key={j}>{x}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dy-split">
        <div>
          {option('time', t('Time column', '시간 열'), data.columns)}
          {option('clock', t('Time unit', '시간 단위'), ['s', 'ms', 'µs'])}
          <label>
            {t('Zero in source units', '원 단위 영점')}
            <input
              type="number"
              defaultValue={0}
              step="any"
              onChange={(e) => setMapping({ ...m, zero: e.target.valueAsNumber })}
            />
          </label>
        </div>
        <div>
          {option('axis', t('Channel', '가속도 열'), data.columns)}
          {option('unit', t('Input unit', '입력 단위'), ['m/s²', 'g', 'mg', 'mm/s²'])}
          <label>
            {t('Scale factor', '배율')}
            <input
              type="number"
              defaultValue={1}
              step="any"
              onChange={(e) => setMapping({ ...m, scale: e.target.valueAsNumber })}
            />
          </label>
        </div>
      </div>
      <small>
        {t(
          'Apply (value − zero) × scale before unit conversion. Check units before replacing the record.',
          '단위 변환 전에 (값 − 영점) × 배율을 적용합니다. 표본 교체 전 단위를 확인하세요.',
        )}
      </small>
      {preview ? (
        <p className="dy-note" data-testid="preview">
          {file} · {fmt(preview.rate)} Hz · {preview.samples.length} ·{' '}
          {fmt(Math.min(...preview.samples), 5)} … {fmt(Math.max(...preview.samples), 5)} m/s²
        </p>
      ) : (
        <p role="alert">
          {t(
            'Check distinct numeric columns, uniform time and nonzero scale.',
            '서로 다른 숫자 열, 균일한 시간 간격과 0이 아닌 배율을 확인하세요.',
          )}
        </p>
      )}
      <div className="dy-row">
        <button disabled={!preview} className="dy-action" onClick={() => preview && apply(preview)}>
          {t('Apply record', '표본 적용')}
        </button>
        <button onClick={cancel}>{t('Cancel import', '불러오기 취소')}</button>
      </div>
    </div>
  )
}
