import { useState, useRef, useEffect } from 'react'
import { useT } from '../../stores/editor'
import { createYard } from './yard'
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
  const [failed, fail] = useState(false)
  const i = Math.min(index, frames.length - 1),
    x = frames[i]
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
          {t('Facility replay', '설비 재생')} · {x.end} min
        </h3>
        <button onClick={() => rig.current?.home()} disabled={failed}>
          {t('Reset view', '시점 초기화')}
        </button>
      </div>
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
        onChange={(e) => set(+e.target.value)}
      />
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
        <small>{t('Schematic · drag to orbit', '개념 모형 · 드래그로 회전')}</small>
      </div>
    </div>
  )
}
