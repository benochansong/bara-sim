import { download } from '../../core/project/actions'
import { flags } from '../../core/lab/cases/86'
import { markers } from '../../core/lab/cases/94'
import { useMemo, useState, useRef, useEffect } from 'react'
import { useT } from '../../stores/editor'
import { createYard } from './facilityScene'
import type { SceneFrame } from '../../core/lab/cases/91'
import { fmt } from '../dynamics/common'
export default function Yard({ frames, stage }: { frames: SceneFrame[]; stage: number }) {
  const t = useT(),
    node = useRef<HTMLCanvasElement>(null),
    rig = useRef<ReturnType<typeof createYard> | null>(null)
  const [index, set] = useState(() =>
    Math.max(
      0,
      frames.findIndex((f) => f.offline),
    ),
  )
  const [playing, play] = useState(false)
  const [rate, speed] = useState(4)
  const starts = useMemo(() => markers(frames).starts, [frames])
  const outage = frames.findIndex((h) => h.offline)
  function seek(n: number) {
    play(false)
    set(Math.min(frames.length - 1, Math.max(0, n)))
  }
  useEffect(() => {
    play(false)
  }, [frames])
  useEffect(() => {
    if (!playing) return
    const stop = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', stop)
    const id = setInterval(() => set((old) => Math.min(frames.length - 1, old + 1)), 1000 / rate)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [playing, rate, frames])
  useEffect(() => {
    if (index >= frames.length - 1) play(false)
  }, [index, frames])
  const [failed, fail] = useState(false)
  const i = Math.min(index, frames.length - 1),
    x = frames[i]
  const bad = flags(x).some(Boolean)
  useEffect(() => {
    try {
      rig.current = createYard(node.current!, stage)
    } catch {
      fail(true)
    }
    return () => {
      rig.current?.dispose()
      rig.current = null
    }
  }, [stage])
  useEffect(() => rig.current?.update(x), [x])
  return (
    <div className="dy-box" data-yard={stage}>
      <div className="dy-row">
        <h3>
          {t('Facility replay', '설비 재생')} · {t('Day', '일차')} {1 + Math.floor((x.end - 1) / 1440)} ·{' '}
          {String(Math.floor((((x.end - 1) % 1440) + 1) / 60)).padStart(2, '0')}:
          {String(x.end % 60).padStart(2, '0')}
        </h3>
        <button onClick={() => rig.current?.home()} disabled={failed}>
          {t('Reset view', '시점 초기화')}
        </button>
      </div>
      {stage >= 95 && !failed && (
        <div className="dy-row" style={{ marginTop: 8 }}>
          {[
            t('Water tank', '저수조'),
            t('Heat store', '축열조'),
            t('Battery bank', '배터리 뱅크'),
            t('PV array', '태양광 어레이'),
            t('Pumps', '펌프군'),
          ].map((label, k) => (
            <button key={k} onClick={() => rig.current?.focus(k)}>
              {label}
            </button>
          ))}
          <button
            className="dy-action"
            onClick={() => {
              play(false)
              if (rig.current) download('facility-' + x.end + 'min.png', rig.current.png())
            }}
          >
            PNG
          </button>
        </div>
      )}
      {failed ? (
        <small>
          {t(
            '3D unavailable. Numerical results remain available.',
            '3D를 사용할 수 없어 계산값만 표시합니다.',
          )}
        </small>
      ) : (
        <canvas
          ref={node}
          style={{
            display: 'block',
            width: '100%',
            height: 'clamp(238px,38cqw,415px)',
            touchAction: 'none',
            borderRadius: 7,
            marginTop: 10,
          }}
        />
      )}
      <input
        type="range"
        aria-label={t('Facility time', '설비 시각')}
        min={0}
        max={frames.length - 1}
        value={i}
        onChange={(e) => seek(+e.target.value)}
      />
      {stage >= 94 && (
        <div className="dy-row">
          <button
            className="dy-action"
            onClick={() => {
              if (i === frames.length - 1) set(0)
              play(!playing)
            }}
          >
            {playing ? t('Pause replay', '재생 일시정지') : t('Play records', '기록 재생')}
          </button>
          <button
            aria-label={t('Previous step', '이전 구간')}
            disabled={i === 0}
            onClick={() => seek(i - 1)}
          >
            −5 min
          </button>
          <button
            aria-label={t('Next step', '다음 구간')}
            disabled={i === frames.length - 1}
            onClick={() => seek(i + 1)}
          >
            +5 min
          </button>
          <button disabled={outage < 0} onClick={() => seek(outage)}>
            {t('Jump to outage', '정전 이동')}
          </button>
          <button disabled={!starts.length} onClick={() => seek(starts.find((k) => k > i) ?? starts[0])}>
            {t('Next gap', '다음 부족')}
          </button>
          <select
            style={{ width: 110 }}
            value={rate}
            onChange={(e) => speed(+e.target.value)}
            aria-label={t('Replay rate', '재생 속도')}
          >
            {[1, 4, 12].map((n) => (
              <option key={n} value={n}>
                {n * 5} min/s
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="dy-read">
        <span style={{ color: '#65bdfb' }}>
          {t('Water', '저수')} {fmt(x.waterPct, 1)}%
        </span>
        <strong>
          {t('Heat', '축열')} {fmt(x.heatPct, 1)}%
        </strong>
        <b>SOC {fmt(x.soc, 1)}%</b>
        {stage >= 92 && (
          <span>
            {t('Pump', '급수')} {fmt(x.pump, 2)} kW · {t('HP', '열펌프')} {fmt(x.hp, 2)} kW
          </span>
        )}
        {stage >= 93 && (
          <span>
            PV {fmt(x.pv, 1)} kW · {x.offline ? t('Isolated', '계통 분리') : t('On grid', '계통 연결')}
          </span>
        )}
        {stage >= 94 && (
          <b style={{ color: bad ? '#ff947a' : '#79d9bc' }}>
            {bad ? t('Supply gap', '공급 부족') : t('Demand served', '수요 충족')}
          </b>
        )}
        {stage >= 95 && (
          <span>
            {t('Allocated', '배정 전력')} {fmt(x.served + x.hp + x.pump, 2)} / {fmt(x.requested, 2)} kW
          </span>
        )}
        <small>{t('Schematic · drag to orbit', '개념 모형 · 드래그로 회전')}</small>
      </div>
    </div>
  )
}
