import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, RotateCcw, StepBack, StepForward, Square } from 'lucide-react'
import { download } from '../../core/project/actions'
import { modePose, motionCSV, pose } from '../../core/dynamics/replay'
import { useT } from '../../stores/editor'
import { fmt, peak, type View } from './common'
import { createRig } from './rig'
import './replay.css'

export default function Replay({ r, c, change }: View) {
  const t = useT(),
    canvas = useRef<HTMLCanvasElement>(null),
    rig = useRef<ReturnType<typeof createRig> | null>(null)
  const [failed, fail] = useState(false),
    [stage, select] = useState(c.sensor),
    [mode, choose] = useState(-1)
  const [playing, play] = useState(false),
    [time, seek] = useState(0),
    [options, setOptions] = useState(c.replay)
  const { speed, gain, ghost, loop } = options
  const modal = mode >= 0,
    m = r.modal[mode],
    duration = modal ? 1 / m.hz : c.duration,
    steps = modal ? 180 : r.time.length - 1
  const move = (s: number) => {
    play(false)
    seek(Math.min(duration, Math.max(0, s)))
  }
  const view = (i: number) => {
    play(false)
    seek(0)
    choose(i)
  }
  const current = pose(r, Math.min(time, c.duration)),
    values = modal ? modePose(m, time) : current.map((p) => p.x)
  const extent = useMemo(() => Math.max(...r.tracks.map((v) => peak(v.x)), 1e-14), [r])
  const chart = useMemo(() => {
    const samples = modal
      ? Array.from({ length: 181 }, (_, i) => modePose(m, (i * duration) / 180)[stage])
      : r.tracks[stage].x
    const scale = Math.max(peak(samples), 1e-14)
    return {
      scale,
      line: samples
        .map(
          (v, i) =>
            ((800 * i) / (samples.length - 1)).toFixed(1) + ',' + (52 - (48 * v) / scale).toFixed(2),
        )
        .join(' '),
    }
  }, [r, stage, m, modal, duration])
  const shift = values.map((v) => (v * 0.55 * gain) / (modal ? 1 : extent))
  useEffect(() => {
    const node = canvas.current!
    try {
      rig.current = createRig(node, c.stages.length, c.sensor, select)
    } catch {
      fail(true)
    }
    return () => {
      rig.current?.dispose()
      rig.current = null
    }
  }, [c.sensor, c.stages.length])
  useEffect(() => {
    rig.current?.update(shift, stage, ghost)
  }, [shift, stage, ghost])
  useEffect(() => {
    const hide = () => {
      if (document.hidden) play(false)
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  const position = useRef(time)
  position.current = time
  useEffect(() => {
    if (!playing) return
    const start = performance.now(),
      origin = position.current >= duration ? 0 : position.current
    let id = 0
    function next(now: number) {
      const s = origin + (now - start) * 0.001 * speed
      if (s >= duration && !loop) {
        seek(duration)
        play(false)
        return
      }
      seek(s % duration)
      id = requestAnimationFrame(next)
    }
    id = requestAnimationFrame(next)
    return () => cancelAnimationFrame(id)
  }, [playing, duration, loop, speed])
  const unit = modal ? '1' : 'mm'
  return (
    <div className="dy-box dy-replay">
      <div className="dy-row">
        <h3>{t('Motion viewer', '운동 보기')}</h3>
        <button aria-pressed={!modal} onClick={() => view(-1)}>
          {t('Response', '응답')}
        </button>
        <button aria-pressed={modal} onClick={() => view(0)}>
          {t('Mode shape', '모드 형상')}
        </button>
        {modal && (
          <select
            aria-label={t('Select mode', '모드 선택')}
            value={mode}
            onChange={(e) => view(+e.target.value)}
          >
            {r.modal.map((a, i) => (
              <option key={i} value={i}>
                #{i + 1} · {fmt(a.hz)} Hz
              </option>
            ))}
          </select>
        )}
        <button
          title={t('Reset camera', '시점 복원')}
          onClick={() => rig.current?.home()}
          disabled={failed}
        >
          <RotateCcw />
        </button>
        <button
          disabled={failed}
          onClick={() => {
            if (rig.current) download('motion.png', rig.current.png())
          }}
        >
          <Camera />
          PNG
        </button>
        <button onClick={() => download('motion.csv', motionCSV(r))}>
          {t('Motion CSV', '시간 응답 CSV')}
        </button>
      </div>
      <div className="dy-rig">
        <div className="dy-scene">
          <canvas ref={canvas} aria-label={t('Spring mass model', '질량 스프링 모델')} />
          <span>
            {modal ? t('Normalized mode', '정규화 모드') : t('Transient', '시간 응답')} · {fmt(time, 5)}{' '}
            s
          </span>
          <small>
            {t('Orange sensor', '주황 센서')} m{c.sensor + 1} · X →
          </small>
          {failed && <p role="alert">{t('WebGL unavailable', 'WebGL을 사용할 수 없습니다.')}</p>}
        </div>
        <div className="dy-stages">
          <small>
            {t('Select mass', '질량 선택')} · {unit}
          </small>
          {values.map((v, i) => (
            <button key={i} onClick={() => select(i)} aria-pressed={stage === i}>
              <b>m{i + 1}</b>
              <span>{fmt(v * (modal ? 1 : 1000), 5)}</span>
            </button>
          ))}
          <small>
            {modal ? t('Relative amplitude', '상대 진폭') : 'v = ' + fmt(current[stage].v, 5) + ' m/s'}
          </small>
        </div>
      </div>
      <div className="dy-row">
        <button className="dy-action" onClick={() => play(!playing)}>
          {playing ? t('Pause motion', '재생 일시정지') : t('Play motion', '운동 재생')}
        </button>
        <button title={t('Stop motion', '재생 정지')} onClick={() => move(0)}>
          <Square />
        </button>
        <button
          title={t('Previous sample', '이전 표본')}
          onClick={() => move(((Math.ceil((time * steps) / duration - 1e-8) - 1) * duration) / steps)}
        >
          <StepBack />
        </button>
        <button
          title={t('Next sample', '다음 표본')}
          onClick={() => move(((Math.floor((time * steps) / duration + 1e-8) + 1) * duration) / steps)}
        >
          <StepForward />
        </button>
        <label>
          {t('Speed', '속도')}
          <select value={speed} onChange={(e) => setOptions({ ...options, speed: +e.target.value })}>
            {[0.001, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('View gain', '표시 배율')}
          <select value={gain} onChange={(e) => setOptions({ ...options, gain: +e.target.value })}>
            {[0.1, 0.25, 0.5, 1, 1.5, 2].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Loop', '반복')}
          <input
            type="checkbox"
            checked={loop}
            onChange={(e) => setOptions({ ...options, loop: e.target.checked })}
          />
        </label>
        <label>
          {t('Rest outline', '기준선')}
          <input
            type="checkbox"
            checked={ghost}
            onChange={(e) => setOptions({ ...options, ghost: e.target.checked })}
          />
        </label>
      </div>
      <svg
        className="dy-motion"
        viewBox="0 0 800 104"
        preserveAspectRatio="none"
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          move((duration * (e.clientX - b.left)) / b.width)
        }}
      >
        <path d="M0 52H800" stroke="#2d495e" />
        <polyline stroke="#45deb8" strokeWidth="1.6" fill="none" points={chart.line} />
        <path d={'M' + (800 * time) / duration + ' 0V104'} stroke="#ffbc71" strokeWidth="2" />
        <circle
          cx={(800 * time) / duration}
          cy={52 - (48 * values[stage]) / chart.scale}
          r="4"
          fill="#ffbd66"
        />
      </svg>
      <input
        aria-label={t('Replay time', '재생 시각')}
        type="range"
        min="0"
        max={duration}
        step={duration / steps}
        value={time}
        onChange={(e) => move(+e.target.value)}
      />
      <div className="dy-row">
        <small>
          m{stage + 1} · ±{fmt(chart.scale * (modal ? 1 : 1000), 4)} {unit} · 0 – {fmt(duration, 5)} s
        </small>
        <button onClick={() => change({ replay: options })}>
          {t('Save playback settings', '재생 설정 저장')}
        </button>
      </div>
      <div className="dy-note">
        {modal
          ? t(
              'One normalized period. Values are dimensionless.',
              '정규화한 한 주기입니다. 값은 무차원입니다.',
            )
          : t(
              'Translation scaled by the maximum sampled motion.',
              '전체 표본의 최대 변위에 비례해 움직임을 확대합니다.',
            )}{' '}
        {t(
          'Schematic geometry. Use slow playback for high frequencies. CSV contains solver samples.',
          '형상은 설명용입니다. 고주파에서는 재생 속도를 낮추세요. CSV에는 시간 해석 표본이 포함됩니다.',
        )}
      </div>
    </div>
  )
}
