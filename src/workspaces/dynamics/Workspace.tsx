import { useEffect, useState } from 'react'
import { AudioLines } from 'lucide-react'
import { get, set, edit, useEditor, useT } from '../../stores/editor'
import type { Model } from '../../core/dynamics/model'
import type { Response } from '../../core/dynamics/transient'
import { Setup } from './Setup'
import { Transient } from './Transient'
import './style.css'

import { Harmonic } from './Harmonic'
import { Signals } from './Signals'
import { Fatigue } from './Fatigue'
import { Design } from './Design'
import { Validation } from './Validation'
import { Decay } from './Decay'
import { Calibration } from './Calibration'
import { lazy } from 'react'
const Replay = lazy(() => import('./Replay'))
const views = [Transient, Harmonic, Signals, Fatigue, Design, Validation, Decay, Calibration, Replay]
type State = { c: Model; trace?: Response; issue?: string }
export default function Workspace() {
  const t = useT(),
    c = useEditor((s) => s.project.dynamics),
    running = useEditor((s) => s.run === 'running')
  const [tab, show] = useState(0),
    [data, receive] = useState<State>({ c })
  const change = (p: Partial<Model>) => edit({ dynamics: { ...c, ...p } })
  const tabs = [
    t('Time response', '시간 응답'),
    t('Frequency response', '주파수 응답'),
    t('Signal analysis', '신호 분석'),
    t('Fatigue', '피로'),
    t('Design study', '설계 탐색'),
    t('Compare', '응답 비교'),
    t('Damping estimate', '감쇠 추정'),
    t('Calibrate', '모델 보정'),
    t('3D replay', '3D 재생'),
  ]
  const Active = views[tab]
  useEffect(() => {
    set({ run: 'running' })
  }, [c])
  useEffect(() => {
    if (!running) return
    let worker: Worker | undefined
    function finish(a: Omit<State, 'c'>) {
      if (get().page !== 'dynamics' || get().project.dynamics !== c || get().run !== 'running') return
      receive({ c, ...a })
      set({ run: 'ready' })
    }
    receive({ c })
    const timer = setTimeout(() => finish({ issue: 'TIMEOUT' }), 30000)
    try {
      worker = new Worker(new URL('../../core/dynamics/worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e) => finish(e.data)
      worker.onerror = (e) => {
        e.preventDefault()
        finish({ issue: 'WORKER' })
      }
      worker.postMessage(c)
    } catch {
      finish({ issue: 'WORKER' })
    }
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [c, running])
  const r = !running && data.c === c ? data.trace : undefined
  const issue =
    data.issue === 'RATE'
      ? t(
          'Increase sample rate to at least 12 times the highest natural or drive frequency.',
          '표본율을 최대 고유주파수 또는 가진 주파수 중 큰 값의 12배 이상으로 높이세요.',
        )
      : data.issue === 'PULSE'
        ? t('Pulse must span at least two samples.', '펄스 폭을 표본 간격의 2배 이상으로 늘리세요.')
        : t(
            'Unable to solve. Check model and energy balance.',
            '계산할 수 없습니다. 모델과 에너지 수지를 확인하세요.',
          )
  return (
    <main className="dy">
      <div className="dy-title">
        <AudioLines />
        <h1>{t('Structural dynamics', '구조 진동 해석')}</h1>
        <span>
          {c.stages.length} DOF · {c.rate} Hz · {c.duration} s
        </span>
      </div>
      <div className="dy-layout">
        <Setup c={c} change={change} />
        <div className="dy-view">
          <div className="dy-tabs">
            {tabs.map((s, i) => (
              <button key={i} aria-pressed={tab === i} onClick={() => show(i)}>
                {s}
              </button>
            ))}
          </div>
          {r ? (
            <Active show={show} c={c} r={r} change={change} />
          ) : (
            <div className="dy-box" role="status">
              {running ? t('Solving', '계산 중') : data.issue ? issue : t('Stopped', '중단됨')}
              <button onClick={() => set({ run: running ? 'ready' : 'running' })}>
                {running ? t('Cancel', '취소') : t('Solve', '계산')}
              </button>
            </div>
          )}
          <small>
            {t(
              'Linear lumped masses · fixed base · assumed inputs for study',
              '선형 집중질량 · 고정 기초 · 교육용 가정 입력',
            )}
          </small>
        </div>
      </div>
    </main>
  )
}
