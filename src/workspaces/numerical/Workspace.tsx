import { useEffect, useState, useRef } from 'react'
import { Activity, Calculator, Download, GitCompare, Play, Square } from 'lucide-react'
import { get, useEditor, set, edit, useT } from '../../stores/editor'
import { book, presets, tabs, kor, labs, notebook, type Book } from '../../core/numerical/catalog'
import { backend, batch } from '../../core/numerical/pool'
import { download } from '../../core/project/actions'
import { Plot, MapView, fmt } from './Plot'
import './style.css'
const korean: Record<string, string> = {
  initial: '초기값',
  length: '길이',
  steps: '단계 수',
  data: '데이터',
  window: '창 함수',
  area: '면적',
  load: '하중',
  left: '왼쪽',
  right: '오른쪽',
  source: '소스',
  max: '최대 반복',
  tol: '허용 오차',
  relative: '상대 오차',
  pre: '대각 전처리',
  guess: '초기 추정',
  seed: '난수 시드',
  constraint: '제약식',
  degree: '차수',
  cost: '비용',
  scale: '배율',
  custom: '사용자 표본',
  COMPLETED: '계산 완료',
  CONVERGED: '수렴',
  SAMPLED: '표본 계산',
  'INVALID INPUT': '입력 오류',
  'MAX ITERATIONS REACHED': '최대 반복 도달',
  CANCELLED: '취소됨',
  DIVERGED: '발산',
  STAGNATED: '정체',
  'NUMERICAL FAILURE': '수치 계산 실패',
}
export default function Workspace() {
  const { project, run, ko } = useEditor(),
    t = useT(),
    saved = project.numerical
  const j = presets[saved.index]?.methods.includes(saved.method) ? saved : book(0),
    spec = presets[j.index],
    results = j.results
  const [tab, B] = useState(spec.tab),
    [progress, P] = useState(''),
    [selected, S] = useState(0),
    mode = useRef(false),
    r = results[selected] ?? results[0]
  const translate = (s: string) => (ko ? (korean[s] ?? s) : s)
  function change(next: Book) {
    set({ run: 'ready' })
    edit({ numerical: next })
    P('')
    S(0)
  }
  function start(compare = false) {
    mode.current = compare
    set({ run: 'running' })
  }
  useEffect(() => {
    if (run !== 'running') return
    const methods = mode.current ? spec.methods : [j.method],
      jobs = methods.map((method) => ({ ...j, method }))
    P('0 / ' + jobs.length)
    const current = () =>
      get().page === 'numerical' && get().project.numerical === saved && get().run === 'running'
    const cancel = batch(
      jobs,
      (n) => P(n + ' / ' + jobs.length),
      (results) => {
        if (current()) {
          mode.current = false
          change({ ...j, results })
        }
      },
      (error) => {
        if (current()) {
          P(error)
          set({ run: 'ready' })
          mode.current = false
        }
      },
    )
    return () => {
      cancel()
      if (get().run === 'ready' && get().project.numerical === saved) {
        P('CANCELLED')
        mode.current = false
      }
    }
  }, [run, saved])
  const busy = run === 'running'
  function input(key: string, value: string) {
    change({ ...j, inputs: { ...j.inputs, [key]: value }, results: [] })
  }
  const options = tab === 11 ? labs : presets.map((_, i) => i)
  const file = async (file?: File) => {
    if (!file) return
    try {
      if (file.size > 3000000) throw Error()
      const text = await file.text()
      if (file.name.endsWith('.csv')) {
        const b = book(22)
        b.inputs.data = text.trim().replace(/^[a-zA-Z].*\n/, '')
        change(b)
        B(10)
      } else {
        const b = notebook.parse(JSON.parse(text))
        if (!presets[b.index]?.methods.includes(b.method)) throw Error()
        change(b)
        B(presets[b.index].tab)
      }
    } catch {
      P('INVALID INPUT')
    }
  }
  return (
    <main className="numerical">
      <div className="nrow">
        <Calculator color="#4edfc8" />
        <h2>{t('Numerical Analysis', '수치해석')}</h2>
        <span className="grow" />
        <small>Float64 · {backend().active} · v1.0</small>
        <label className="nfile">
          {t('Import', '가져오기')} CSV / JSON
          <input
            hidden
            type="file"
            accept=".csv,.json"
            onChange={(e) => {
              void file(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <button onClick={() => download('numerical.json', JSON.stringify(j))}>
          <Download />
          JSON
        </button>
        <button
          disabled={!r}
          onClick={() =>
            download(
              'results.csv',
              [
                'method,status,ms,iterations,residual,index,x,y,z,history',
                ...results.flatMap((q) =>
                  Array.from({ length: Math.max(q.points.length, q.history.length, 1) }, (_, i) =>
                    [
                      q.method,
                      q.status,
                      q.ms,
                      q.iterations,
                      q.residual,
                      i,
                      ...[0, 1, 2].map((k) => q.points[i]?.[k]),
                      q.history[i],
                    ].join(','),
                  ),
                ),
              ].join('\n'),
            )
          }
        >
          CSV
        </button>
      </div>
      <div className="nrow ntabs">
        {tabs.map((s, i) => (
          <button
            className={tab === i ? 'active' : ''}
            key={s}
            onClick={() => {
              B(i)
              if (i !== 11) change(book(presets.findIndex((p) => p.tab === i)))
            }}
          >
            {t(s, kor[i])}
          </button>
        ))}
      </div>
      <div className="ngrid">
        <section>
          <h3>{tab === 11 ? t('Experiments', '실험') : t('Mathematical model', '수학 모델')}</h3>
          <select
            aria-label="Preset"
            value={tab === 11 ? '' : j.index}
            onChange={(e) => {
              const n = +e.target.value,
                i = options[n]
              change(
                book(i, tab === 11 && n === 13 ? 'Eigen' : tab === 11 && n === 3 ? 'LU' : undefined),
              )
              if (tab !== 11) B(presets[i].tab)
            }}
          >
            {tab === 11 && (
              <option disabled value="">
                {t('Select experiment', '실험 선택')}
              </option>
            )}
            {options.map((i, n) => (
              <option key={n} value={n}>
                {String(n + 1).padStart(2, '0')} · {t(presets[i].name, presets[i].ko)}
              </option>
            ))}
          </select>
          <h3>{t('Solver', '솔버')}</h3>
          <select
            aria-label="Method"
            value={j.method}
            onChange={(e) => change({ ...j, method: e.target.value, results: [] })}
          >
            {spec.methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <p>{spec.formula}</p>
          {Object.keys(spec.inputs).map((key) => (
            <label className="nparam" key={key}>
              {translate(key)}
              {key === 'window' || key === 'pre' ? (
                <select value={j.inputs[key]} onChange={(e) => input(key, e.target.value)}>
                  {(key === 'pre' ? ['0', '1'] : ['Rectangular', 'Hann', 'Hamming', 'Blackman']).map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </select>
              ) : ['A', 'B', 'data', 'f'].includes(key) ? (
                <textarea
                  spellCheck={false}
                  aria-label={key}
                  rows={key === 'data' ? 5 : 2}
                  value={j.inputs[key] ?? ''}
                  onChange={(e) => input(key, e.target.value)}
                />
              ) : (
                <input
                  aria-label={key}
                  value={j.inputs[key] ?? ''}
                  onChange={(e) => input(key, e.target.value)}
                />
              )}
            </label>
          ))}
          <div className="nrow">
            {busy ? (
              <button onClick={() => set({ run: 'ready' })}>
                <Square />
                {t('Cancel', '취소')}
              </button>
            ) : (
              <>
                <button className="run" onClick={() => start()}>
                  <Play />
                  {t('Calculate', '계산')}
                </button>
                {spec.methods.length > 1 && (
                  <button onClick={() => start(true)}>
                    <GitCompare />
                    {t('Compare', '비교')}
                  </button>
                )}
              </>
            )}
          </div>
          <p role="status">{translate(progress)}</p>
        </section>
        <section>
          <div className="nrow">
            <Activity color="#51e0ce" />
            <h3>{t(spec.name, spec.ko)}</h3>
          </div>
          {!r && (
            <div className="nintro">
              <b>{spec.formula}</b>
              <p>
                {t(
                  'Edit inputs and calculate. Compare methods using the same model.',
                  '입력값을 편집한 뒤 계산하세요. 동일한 모델에서 방법별 결과를 비교할 수 있습니다.',
                )}
              </p>
            </div>
          )}
          <Plot results={results} kind={spec.kind} />
          {r?.matrix.length > 0 && <MapView rows={r.matrix} mode={r.method} />}
          <h3>{t('Calculation monitor', '계산 모니터')}</h3>
          <div className="nresults">
            <div>
              <span>{t('Method', '방법')}</span>
              <span>{t('Status', '상태')}</span>
              <span>ms</span>
              <span>{t('Steps', '반복')}</span>
              <span>Δ / ‖r‖</span>
            </div>
            {results.map((v, i) => (
              <button key={i} onClick={() => S(i)} className={i === selected ? 'active' : ''}>
                <span>{v.method}</span>
                <span>{translate(v.status)}</span>
                <span>{v.ms.toFixed(2)}</span>
                <span>{v.iterations}</span>
                <span>{v.residual === null ? '—' : fmt(v.residual)}</span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <h3>{t('Result inspector', '결과 상세')}</h3>
          {r && (
            <>
              <small>
                {r.method} · {t(r.validation, '사용자 입력 미검증')}
              </small>
              <p>{r.warnings.join(' · ')}</p>
              <div className="values">{pretty(r.summary)}</div>
            </>
          )}
          <p>
            {t(
              'Residual and solution error differ. Check scaling, units and step refinement.',
              '잔차와 해의 오차는 다릅니다. 단위와 스케일, 간격에 따른 변화를 확인하세요.',
            )}
          </p>
          <details>
            <summary>{t('Input guide', '입력 안내')}</summary>
            <p>
              {t(
                'Matrix rows on separate lines. Comma-separated vectors. Use * for products, ^ for powers and ; between equations. SI inputs.',
                '행렬은 행마다 줄을 바꾸고 벡터는 쉼표로 구분하세요. 곱셈은 *, 거듭제곱은 ^, 연립식 구분은 ;를 사용하세요. SI 단위 기준입니다.',
              )}
            </p>
            <small>sin cos tan exp log sqrt abs pi</small>
          </details>
          <details>
            <summary>{t('Environment', '실행 환경')}</summary>
            <p>
              {navigator.userAgent} · {navigator.hardwareConcurrency} threads
            </p>
          </details>
        </section>
      </div>
    </main>
  )
}
function pretty(s: string) {
  try {
    return Object.entries(JSON.parse(s) as Record<string, unknown>)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <pre>{typeof v === 'number' ? fmt(v) : JSON.stringify(v)}</pre>
        </div>
      ))
  } catch {
    return s
  }
}
