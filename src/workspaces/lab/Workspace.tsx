import { Choices } from './Choices'
import { ReportTables } from './ReportTables'
import { Targets } from './Targets'
import { PackageActions } from './Package'
import { Balance } from './Balance'
import { Matrix } from './Matrix'
import { Level } from './Level'
import { Intervals } from './Intervals'
import { MeterFile } from './MeterFile'
import { CurveFile } from './Sources'
import type { Sources } from '../../core/lab/sources'
import { useMemo, useState, lazy, Suspense } from 'react'
import {
  SlidersHorizontal,
  ListChecks,
  Boxes,
  GitCompare,
  Workflow,
  ChartNoAxesCombined,
  Zap,
  BatteryCharging,
  ClipboardCheck,
  Gauge,
  FlaskConical,
  Pin,
  Download,
  RotateCcw,
  Fan,
  Waves,
  Thermometer,
  Network,
} from 'lucide-react'
import { edit, useEditor, useT } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { catalog } from '../../core/lab/catalog'
import { sections } from './Balance'
import { bi, run, csv, type Values } from '../../core/lab/model'
import { Num, Plot, fmt } from '../dynamics/common'
import '../dynamics/style.css'
import { Audit, Review, ReviewActions } from './Review'
import './lab.css'
const Yard = lazy(() => import('./Yard'))
const groups = [
  'Rotating machinery|회전기계',
  'Hydraulics|배관 수리',
  'Thermal storage|열저장',
  'Plant operations|설비 운전',
  'Pump bench|펌프 시험',
  'Level control|수위 제어',
  'Site power|사업장 전력',
  'Resilience|정전 대응',
  'Validation|운전 검증',
  'Time series|다일 해석',
  'Coupled supply|공급 연동',
  'Scenario planning|운전안 비교',
  '3D facility|3D 설비',
  'Final review|종합 검토',
]
const icons = [
  Fan,
  Waves,
  Thermometer,
  Network,
  Gauge,
  SlidersHorizontal,
  Zap,
  BatteryCharging,
  ClipboardCheck,
  ChartNoAxesCombined,
  Workflow,
  GitCompare,
  Boxes,
  ListChecks,
]
export default function Workspace() {
  const lab = useEditor((s) => s.project.lab),
    ko = useEditor((s) => s.ko),
    t = useT()
  const label = (s: string) => bi(s, ko)
  const change = (p: Partial<typeof lab>) => edit({ lab: { ...lab, ...p } })
  const study = catalog.find((s) => s.id === lab.id) ?? catalog[0],
    section = Math.floor((study.id - 31) / 5)
  const [axis, choose] = useState(1)
  const site = study.fields.some(([key]) => key === 'siteBase')
  const grouped = (study.id >= 46 && study.id <= 50) || site || study.id >= 83
  const solve = (values: Values, sources?: Sources) => {
    try {
      return { result: run(study, values, sources) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Invalid model|모델 오류' }
    }
  }
  const { result: r, error } = useMemo(
    () => solve(lab.values, lab.sources),
    [study, lab.values, lab.sources],
  )
  const column = r?.columns[axis] ? axis : 1
  const companion = r?.pair?.[0] === column ? r.pair[1] : undefined
  const pin = lab.pin?.id === study.id ? lab.pin : undefined
  const ref = useMemo(() => (pin ? solve(pin.values, pin.sources).result : undefined), [pin, study])
  const same =
    r && ref && r.rows.length === ref.rows.length && r.rows.every((row, i) => row[0] === ref.rows[i][0])
  function switchStudy(id: number) {
    choose(1)
    change({ id })
  }
  function defaults() {
    const values = { ...lab.values }
    for (const [key] of study.fields) delete values[key]
    change({ values })
  }
  return (
    <main className="dy plant">
      <div className="dy-title">
        <FlaskConical />
        <h1>{t('Engineering lab', '설비 해석실')}</h1>
        <span>{t('Educational models · linked inputs', '교육용 모델 · 설비별 입력 공유')}</span>
        <select
          style={{ marginLeft: 'auto', maxWidth: '100%', width: 232 }}
          aria-label={t('Jump to study', '해석 바로가기')}
          value={study.id}
          onChange={(e) => switchStudy(+e.target.value)}
        >
          {groups.map((g, i) => (
            <optgroup key={g} label={label(g)}>
              {catalog
                .filter((c) => Math.floor((c.id - 31) / 5) === i)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {label(c.name)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="dy-tabs">
        {groups.map((g, i) => {
          const first = 31 + i * 5,
            Icon = icons[i]
          return catalog.some((s) => s.id === first) ? (
            <button aria-pressed={section === i} key={i} onClick={() => switchStudy(first)}>
              <Icon />
              {label(g)}
            </button>
          ) : null
        })}
      </div>
      <div className="lab-nav">
        {catalog
          .filter((s) => Math.floor((s.id - 31) / 5) === section)
          .map((s) => (
            <button
              key={s.id}
              data-study={s.id}
              aria-pressed={s.id === study.id}
              onClick={() => switchStudy(s.id)}
            >
              <b>{s.id}</b>
              {label(s.name)}
            </button>
          ))}
      </div>
      <div className="dy-layout">
        <div className="dy-box lab-input">
          <div className="dy-row">
            <h3>{t('Parameters', '입력 조건')}</h3>
            <button title={t('Reset inputs', '입력 초기화')} onClick={defaults}>
              <RotateCcw />
            </button>
          </div>
          {study.id >= 71 && study.id <= 75 && <MeterFile />}
          {study.fields.some((f) => f[0] === 'baseScale') && <Intervals />}
          {((study.id >= 51 && study.id <= 55) ||
            site ||
            study.fields.some((f) => f[0] === 'flowSet')) && <CurveFile />}
          {(!grouped
            ? [[t('Inputs', '입력'), study.fields] as const]
            : site || study.id >= 83
              ? sections(study.fields).map(([name, f]) => [label(name), f] as const)
              : ([
                  [t('Operation', '운전'), study.fields.slice(25)],
                  [t('Thermal store', '축열조'), study.fields.slice(0, 9)],
                  [t('Heat pump & loads', '열펌프·부하'), study.fields.slice(9, 14)],
                  [t('Pipe & pump', '배관·펌프'), study.fields.slice(14, 25)],
                ] as const)
          ).map(([heading, fields], i) => {
            const controls = fields.map(([key, title, unit, value, min, max]) => (
              <Num
                key={key}
                label={label(title) + (unit === '1' ? '' : ' · ' + unit)}
                min={min}
                max={max}
                value={lab.values[key] ?? value}
                onValue={(x) => change({ values: { ...lab.values, [key]: x } })}
              />
            ))
            return !grouped ? (
              controls
            ) : (
              <details key={study.id + '-' + i} open={i === 0}>
                <summary>{heading}</summary>
                {controls}
              </details>
            )
          })}
          <div className="dy-note">
            {t(
              'Matching inputs carry across studies. Enter to apply.',
              '같은 설비 조건을 공유합니다. Enter로 반영하세요.',
            )}
          </div>
        </div>
        <div className="dy-view">
          <div className="dy-row">
            <h3 data-testid="lab-title">{label(study.name)}</h3>
            {r?.transfer && (
              <button
                className="dy-action"
                onClick={() => {
                  const action = r.transfer!
                  choose(1)
                  change({ id: action.id, values: { ...lab.values, ...action.values } })
                }}
              >
                {label(r.transfer.label)}
              </button>
            )}
            {study.id >= 99 && <PackageActions key={study.id} study={study} result={r} />}
            {(study.id === 50 || study.id === 75) && (
              <ReviewActions key={study.id} study={study} r={r} />
            )}
            <button
              disabled={!pin && !r}
              onClick={() =>
                change({
                  pin: pin ? undefined : { id: study.id, values: lab.values, sources: lab.sources },
                })
              }
            >
              <Pin />
              {pin ? t('Unpin', '기준 해제') : t('Pin result', '기준 고정')}
            </button>
            <button disabled={!r} onClick={() => r && download('study-' + study.id + '.csv', csv(r))}>
              <Download />
              CSV
            </button>
          </div>
          {r ? (
            <>
              <div className="dy-cards">
                {r.metrics.map(([name, value, unit], i) => (
                  <div key={i}>
                    <small>{label(name)}</small>
                    <b>
                      {fmt(value, 4)} <small>{unit === '1' ? '' : unit}</small>
                    </b>
                    {ref && ref.metrics[i][0] === name && (
                      <span>Δ {fmt(value - ref.metrics[i][1], 5)}</span>
                    )}
                  </div>
                ))}
              </div>
              {study.id >= 56 && study.id <= 59 && <Level rows={r.rows} />}
              {study.id === 70 && (
                <Matrix
                  rows={r.rows}
                  apply={(packKWh, holdPct) => {
                    choose(1)
                    change({ id: 68, values: { ...lab.values, packKWh, holdPct } })
                  }}
                />
              )}
              {r.summary && (
                <div className="dy-box" data-testid="summary">
                  <Table
                    key={study.id}
                    rows={r.summary.rows}
                    labels={r.summary.columns.map(([k, u]) => label(k) + (u === '1' ? '' : ' · ' + u))}
                  />
                </div>
              )}
              {study.id === 90 && (
                <Choices
                  rows={r.rows}
                  apply={(leadMin, waterFirst) => {
                    choose(1)
                    change({ id: 85, values: { ...lab.values, leadMin, waterFirst } })
                  }}
                />
              )}
              {r.scene && (
                <Suspense fallback={<small>{t('Loading 3D', '3D 로딩')}</small>}>
                  <Yard key={study.id} frames={r.scene} stage={study.id} />
                </Suspense>
              )}
              {r.checks && <Targets checks={r.checks} />}
              {r.tables && <ReportTables tables={r.tables} />}
              {r.audit && <Audit data={r.audit} />}
              {r.bus && <Balance bus={r.bus} />}
              {r.review && <Review result={r} />}
              <div className="dy-box">
                <div className="dy-row">
                  {r.columns.map(
                    ([name], i) =>
                      i > 0 && (
                        <button key={i} aria-pressed={i === column} onClick={() => choose(i)}>
                          {label(name)}
                        </button>
                      ),
                  )}
                </div>
                <Plot
                  xs={r.rows.map((row) => row[0])}
                  ys={r.rows.map((row) => row[column])}
                  xUnit={r.columns[0][1]}
                  yUnit={r.columns[column][1]}
                  second={
                    same
                      ? ref.rows.map((row) => row[column])
                      : !ref && companion
                        ? r.rows.map((row) => row[companion])
                        : undefined
                  }
                />
                <small>
                  {label(r.columns[0][0])} · {r.columns[0][1]}{' '}
                  {!ref && companion && (
                    <strong style={{ color: '#ffb75c' }}>
                      {' '}
                      / {t('Orange', '주황')} · {label(r.columns[companion][0])}
                    </strong>
                  )}
                  {ref &&
                    (same
                      ? t(' / Orange = pinned result', ' / 주황 = 기준')
                      : t(
                          ' / Different grid. Compare metrics above.',
                          ' / 축이 달라 상단 지표로 비교합니다.',
                        ))}
                </small>
              </div>
              <details className="dy-box">
                <summary>
                  {t('Data table', '결과 표')} · {r.rows.length}
                </summary>
                <Table
                  key={study.id}
                  rows={r.rows}
                  labels={r.columns.map(([n, u]) => label(n) + ' · ' + u)}
                />
              </details>
            </>
          ) : (
            <div className="dy-box" role="alert">
              {label(error ?? 'Error|오류')}
            </div>
          )}
          <div className="dy-note">{label(study.note)}</div>
        </div>
      </div>
    </main>
  )
}
function Table({ rows, labels }: { rows: number[][]; labels: string[] }) {
  const [page, setPage] = useState(0)
  const last = Math.floor((rows.length - 1) / 50),
    i = Math.min(page, last)
  return (
    <>
      <div className="dy-row">
        <button disabled={!i} onClick={() => setPage(i - 1)}>
          ←
        </button>
        {i + 1} / {last + 1}
        <button disabled={i === last} onClick={() => setPage(i + 1)}>
          →
        </button>
      </div>
      <div className="dy-scroll">
        <table>
          <thead>
            <tr>
              {labels.map((l, j) => (
                <th key={j}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(50 * i, 50 * i + 50).map((row, j) => (
              <tr key={j}>
                {row.map((v, k) => (
                  <td key={k}>{fmt(v, 6)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
