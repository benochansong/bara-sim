import { useT } from '../../stores/editor'
import { example, type Model } from '../../core/dynamics/model'
import { Num, type Inputs } from './common'
export function Setup({ c, change }: Inputs) {
  const t = useT(),
    n = c.stages.length
  return (
    <div className="dy-box dy-setup">
      <h3>{t('Model library', '모델 예제')}</h3>
      <div className="dy-row">
        {[t('Single', '단일 질량'), t('Machine', '장비 받침대'), t('Building', '건물')].map((s, i) => (
          <button
            key={i}
            onClick={() => change({ ...example(i + 1), signal: c.signal, validation: c.validation })}
          >
            {s}
          </button>
        ))}
      </div>
      <h3>{t('Mass & stiffness', '질량과 강성')}</h3>
      <small>{t('From the base upward · kg, N/m', '기초에서 위로 · kg, N/m')}</small>
      {c.stages.map((stage, i) => (
        <div className="dy-stage" key={i}>
          {(['mass', 'stiffness'] as const).map((k) => (
            <Num
              key={k}
              label={(k === 'mass' ? 'm' : 'k') + (i + 1)}
              min={0.01}
              max={k === 'mass' ? 1e7 : 1e10}
              value={stage[k]}
              onValue={(v) =>
                change({ stages: c.stages.map((s, j) => (j === i ? { ...s, [k]: v } : s)) })
              }
            />
          ))}
        </div>
      ))}
      <div className="dy-row">
        <button
          disabled={n >= 6}
          onClick={() => change({ stages: [...c.stages, { ...c.stages[n - 1] }] })}
        >
          + {t('Stage', '단 추가')}
        </button>
        <button
          disabled={n <= 1}
          onClick={() =>
            change({
              stages: c.stages.slice(0, -1),
              sensor: Math.min(c.sensor, n - 2),
              source: Math.min(c.source, n - 2),
            })
          }
        >
          − {t('Remove', '제거')}
        </button>
      </div>
      <Num
        label={t('Damping ζ', '모드 감쇠비 ζ')}
        min={0}
        max={1}
        value={c.damping}
        onValue={(damping) => change({ damping })}
      />
      <h3>{t('Excitation & sensor', '가진 및 센서')}</h3>
      <select
        aria-label={t('Drive', '가진')}
        value={c.drive}
        onChange={(e) => change({ drive: e.target.value as Model['drive'] })}
      >
        <option value="pulse">{t('Force pulse', '직사각형 힘')}</option>
        <option value="release">{t('Release', '초기 변위 방출')}</option>
        <option value="sine">{t('Harmonic force', '조화력')}</option>
      </select>
      {(['source', 'sensor'] as const).map((k) => (
        <label key={k}>
          {k === 'source' ? t('Input', '입력') : t('Sensor', '센서')}
          <select value={c[k]} onChange={(e) => change({ [k]: +e.target.value })}>
            {c.stages.map((_, i) => (
              <option value={i} key={i}>
                m{i + 1}
              </option>
            ))}
          </select>
        </label>
      ))}
      {c.drive === 'release' ? (
        <Num
          label={t('Offset · mm', '초기 변위 · mm')}
          value={c.offset}
          min={-1e3}
          max={1e3}
          onValue={(offset) => change({ offset })}
        />
      ) : (
        <Num
          label={t('Force · N', '힘 · N')}
          value={c.force}
          min={-1e8}
          max={1e8}
          onValue={(force) => change({ force })}
        />
      )}
      {c.drive === 'sine' && (
        <Num
          label={t('Frequency · Hz', '주파수 · Hz')}
          value={c.frequency}
          min={0.01}
          max={1000}
          onValue={(frequency) => change({ frequency })}
        />
      )}
      {c.drive === 'pulse' && (
        <Num
          label={t('Pulse · s', '펄스 폭 · s')}
          value={c.pulse}
          min={0.001}
          max={8}
          onValue={(pulse) => change({ pulse })}
        />
      )}
      <h3>{t('Sampling', '표본화')}</h3>
      <label>
        {t('Rate · Hz', '표본율 · Hz')}
        <select value={c.rate} onChange={(e) => change({ rate: +e.target.value as Model['rate'] })}>
          {[128, 256, 512, 1024, 2048].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        {t('Duration · s', '길이 · s')}
        <select
          value={c.duration}
          onChange={(e) => change({ duration: +e.target.value as Model['duration'] })}
        >
          {[1, 2, 4, 8].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
