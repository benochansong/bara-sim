import { useRef, useState } from 'react'
import {
  Activity,
  CircuitBoard,
  Download,
  Upload,
  Pin,
  PinOff,
  CircleAlert,
  Square,
  Play,
} from 'lucide-react'
import { edit, get, set, useEditor, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { fieldCSV, readReport, report } from '../../core/electrothermal/exchange'
import type { Config } from '../../core/electrothermal/model'
import { name, explain } from './labels'
import { Inputs } from './Inputs'
import { FieldView } from './FieldView'
import { Inspector, MetricsStrip } from './Results'
import { useSolve } from './useSolve'
import './style.css'

export default function Workspace() {
  const t = useT(),
    c = useEditor((s) => s.project.electrothermal),
    { model, baseline } = c
  const { running, result: r, reference, issue, step, error } = useSolve(c)
  const [selection, pick] = useState<number>()
  const [invalid, warn] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function replace(next: Config) {
    warn(false)
    pick(undefined)
    edit({ electrothermal: next })
  }
  async function load(file: File) {
    try {
      if (file.size > 4_000_000) throw Error()
      const next = readReport(await file.text())
      if (get().page === 'electrothermal' && get().project.electrothermal === c) replace(next)
    } catch {
      warn(true)
    }
  }
  const selected = selection !== undefined && r?.field[selection] ? selection : (r?.hottest ?? 0)
  const state = running
    ? t('Solving', '계산 중')
    : issue
      ? t('Check model', '모델 확인')
      : r
        ? t('Converged', '수렴 완료')
        : t('Stopped', '중단됨')
  return (
    <main className="et">
      <div className="et-title">
        <div className="et-mark">
          <CircuitBoard />
        </div>
        <div>
          <h1>{t('Electrothermal analysis', '전기·열 연성 해석')}</h1>
          <span>
            {t('DC conduction · Joule heating · Steady state', '직류 전도 · 줄 발열 · 정상상태')}
          </span>
        </div>
        <div className={'et-state dot ' + (r ? 'green' : '')} role="status">
          {state}
          {r
            ? ' · ' + r.history.length + ' ' + t('iterations', '회') + ' · ' + r.ms.toFixed(0) + ' ms'
            : ''}
        </div>
        <div className="et-tools">
          <input
            hidden
            ref={input}
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void load(file)
              e.target.value = ''
            }}
          />
          <button title={t('Import JSON', 'JSON 불러오기')} onClick={() => input.current?.click()}>
            <Upload />
            {t('Import', '불러오기')}
          </button>
          <button
            disabled={!r}
            onClick={() => r && download('electrothermal.json', report(c, r, reference))}
          >
            <Download />
            JSON
          </button>
          <button disabled={!r} onClick={() => r && download('field.csv', fieldCSV(r))}>
            <Download />
            CSV
          </button>
        </div>
      </div>
      {invalid && (
        <div role="alert" className="et-warn">
          {explain('IMPORT', t)}
          <button onClick={() => warn(false)}>×</button>
        </div>
      )}
      <div className="et-layout">
        <Inputs model={model} change={(model) => replace({ ...c, model })} />
        <div className="et-center">
          <div className="et-bar">
            <b>
              <Activity />
              {t('Field results', '분포 해석 결과')}
            </b>
            {baseline && (
              <span>
                {t('Reference', '기준')} · {name(baseline.shape, t)} ·{' '}
                {baseline.drive === 'current' ? baseline.amps + ' A' : baseline.millivolts + ' mV'}
              </span>
            )}
            <button
              disabled={!baseline && !r}
              onClick={() => replace({ ...c, baseline: baseline ? undefined : model })}
            >
              {baseline ? <PinOff /> : <Pin />}
              {baseline ? t('Clear reference', '기준 해제') : t('Pin reference', '기준 고정')}
            </button>
          </div>
          {r ? (
            <>
              <MetricsStrip metrics={r.metrics} reference={reference} />
              <FieldView
                key={model.shape + model.resolution}
                result={r}
                model={model}
                selected={selected}
                pick={pick}
              />
            </>
          ) : (
            <div className="et-box et-empty">
              {issue ? <CircleAlert /> : <Activity />}
              <b>{state}</b>
              {issue && <div role="alert">{explain(issue, t)}</div>}
              {running && step !== undefined && (
                <span>
                  {step} / 80 · ΔT {error?.toExponential(2)} K
                </span>
              )}
              <button className="et-primary" onClick={() => set({ run: running ? 'ready' : 'running' })}>
                {running ? <Square /> : <Play />}
                {running ? t('Cancel', '취소') : t('Solve', '해석 실행')}
              </button>
            </div>
          )}
        </div>
        {r && <Inspector model={model} result={r} cell={r.field[selected]} />}
      </div>
      <div className="et-note">
        {t(
          '2D thin plate · Assumed properties · Educational model, no certified current rating',
          '2차원 박판 · 가정 물성 · 교육용 모델이며 인증된 허용 전류를 제공하지 않습니다.',
        )}
      </div>
    </main>
  )
}
