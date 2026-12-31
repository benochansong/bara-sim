import { download } from '../../core/project/actions'
import { useT } from '../../stores/editor'
import { damage } from '../../core/dynamics/fatigue'
import { Num, Plot, Cards, type View, fmt } from './common'

export function Fatigue({ c, r, change }: View) {
  const t = useT(),
    f = c.fatigue,
    patch = (p: Partial<typeof f>) => change({ fatigue: { ...f, ...p } })
  function num(k: Exclude<keyof typeof f, 'goodman'>, label: string, min: number, max: number) {
    return <Num value={f[k]} label={label} min={min} max={max} onValue={(v) => patch({ [k]: v })} />
  }
  let result
  try {
    result = damage(r.spring, f)
  } catch {
    result = null
  }
  const bins = result?.bins.slice().sort((a, b) => b.contribution - a.contribution) ?? []
  function csv() {
    download(
      'cycles.csv',
      [
        'start_s,end_s,count,range_MPa,mean_MPa,amp_MPa,effective_MPa,damage_per_block',
        ...bins.map((b) =>
          [
            r.time[b.start],
            r.time[b.end],
            b.count,
            b.range,
            b.mean,
            b.amplitude,
            b.corrected,
            b.contribution,
          ].join(','),
        ),
      ].join('\n'),
    )
  }
  return (
    <>
      <div className="dy-box">
        <h3>
          {t('Axial member assumption', '가상 축 부재 가정')} · k{c.sensor + 1}
        </h3>
        <div className="dy-split">
          <div>
            {num('area', t('Area · mm²', '단면적 · mm²'), 0.001, 1e7)}
            {num('preload', t('Initial stress · MPa', '초기 응력 · MPa'), -1e4, 1e4)}
            {num('kt', t('Concentration Kt', '응력집중 Kt'), 1, 20)}
            {num('ultimate', t('Tensile limit · MPa', '인장강도 · MPa'), 1, 1e5)}
          </div>
          <div>
            {num('reference', t('S–N amplitude · MPa', 'S–N 진폭 · MPa'), 0.01, 1e4)}
            {num('cycles', t('Reference cycles', '기준 반복 수'), 1, 1e12)}
            {num('slope', t('Exponent m', '지수 m'), 1, 20)}
            {num('blocks', t('Independent blocks', '독립 블록 수'), 1, 1e12)}
          </div>
        </div>
        <label>
          {t('Goodman · tensile mean only', 'Goodman · 인장 평균응력만 보정')}
          <input
            type="checkbox"
            checked={f.goodman}
            onChange={(e) => patch({ goodman: e.target.checked })}
          />
        </label>
        <small>
          σ = σ₀ + Kt F / A ·{' '}
          {t(
            'Assumed S–N curve for comparison only. No service life or safety rating.',
            '비교용 가정 S–N 곡선입니다. 실제 수명이나 안전성을 판정하지 않습니다.',
          )}
        </small>
      </div>
      {result ? (
        <>
          <Cards
            items={[
              [t('Range · MPa', '범위 · MPa'), fmt(result.min, 2) + ' … ' + fmt(result.max, 2)],
              [t('Cycles / block', '블록당 사이클'), fmt(result.count)],
              ['Miner D / ' + t('block', '블록'), fmt(result.sum)],
              [t('Cumulative D', '누적 D'), fmt(result.total)],
            ]}
          />
          <div className="dy-box">
            <h3>{t('Stress history', '응력 이력')}</h3>
            <Plot xs={r.time} ys={result.stress} xUnit="s" yUnit="MPa" />
          </div>
          <div className="dy-box">
            <div className="dy-row">
              <h3>
                {t('Rainflow · top 100 by damage per block', '레인플로우 · 블록당 손상 상위 100건')}
              </h3>
              <button onClick={csv}>CSV</button>
            </div>
            <div className="dy-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      't₁ → t₂ (s)',
                      t('Count', '횟수'),
                      'Δσ (MPa)',
                      'σₘ (MPa)',
                      'σₐ (MPa)',
                      'σₑ (MPa)',
                      'D',
                    ].map((a) => (
                      <th key={a}>{a}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bins.slice(0, 100).map((b, i) => (
                    <tr key={i}>
                      <td>
                        {fmt(r.time[b.start])} → {fmt(r.time[b.end])}
                      </td>
                      {[b.count, b.range, b.mean, b.amplitude, b.corrected, b.contribution].map(
                        (v, j) => (
                          <td key={j}>{fmt(v)}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div role="alert" className="dy-box">
          {t(
            'Peak stress and reference amplitude must stay below the assumed tensile limit.',
            '최대 응력과 기준 응력진폭은 가정한 인장강도보다 작아야 합니다.',
          )}
        </div>
      )}
    </>
  )
}
