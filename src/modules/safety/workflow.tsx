import { useState } from 'react'
import { Check, Choice } from '../../components/Fields'
import { edit, get, useEditor, useT } from '../../stores/editor'
import { download, select, camera } from '../../core/project/actions'
import { job, rule, question, categories, type Training } from './catalog'
import { quiz, ghs, points } from './lessons'
import { assess } from './engine'
import { reports, disclaimer, exportReport } from './report'
import { active } from '../../core/simulation/Runtime'
export const update = (v: Partial<Training>) => edit({ training: { ...get().project.training, ...v } })
export function text(label: string, value: string, on: (v: string) => void) {
  return (
    <label style={{ display: 'block', margin: '5px 0' }}>
      {label}
      <input
        style={{ width: '100%' }}
        maxLength={1000}
        value={value}
        onChange={(e) => on(e.target.value)}
      />
    </label>
  )
}
export function focus(id: string) {
  const o = get().project.objects.find((x) => x.id === id)
  if (!o) return
  select(id)
  const [x, y, z] = o.position
  camera({ target: [x, y + 1, z], eye: [x + 3, y + 3, z + 5], ortho: false })
}
export function Workflow() {
  const { project: p } = useEditor(),
    t = useT(),
    c = p.training
  return (
    <>
      <h3>{t('Scenario editor', '시나리오 편집기')}</h3>
      {(['goal', 'steps', 'criteria'] as const).map((k, i) => (
        <div key={k}>
          {text(t(['Goal', 'Procedure', 'Criteria'][i], ['목표', '절차', '평가 기준'][i]), c[k], (v) =>
            update({ [k]: v }),
          )}
        </div>
      ))}
      <details>
        <summary>JSA · {t('Job steps', '작업 단계')}</summary>
        {c.jobs.map((a, i) => {
          const patch = (v: Partial<typeof a>) =>
            update({ jobs: c.jobs.map((x, j) => (i === j ? { ...a, ...v } : x)) })
          return (
            <details key={i}>
              <summary>
                {i + 1} · {a.step}
              </summary>
              {(['name', 'location', 'step', 'hazard', 'existing', 'additional', 'role'] as const).map(
                (k, j) => (
                  <div key={k}>
                    {text(
                      t(k, ['작업명', '위치', '단계', '위험', '기존 대책', '추가 대책', '책임자'][j]),
                      a[k],
                      (v) => patch({ [k]: v }),
                    )}
                  </div>
                ),
              )}
              <select value={a.equipment} onChange={(e) => patch({ equipment: e.target.value })}>
                <option value="">—</option>
                {p.objects.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <button onClick={() => focus(a.equipment)}>{t('Locate', '위치 확인')}</button>
              <Check name="Reviewed" value={a.reviewed} on={(reviewed) => patch({ reviewed })} />
              <button
                disabled={!i}
                onClick={() => {
                  const jobs = [...c.jobs]
                  jobs.splice(i - 1, 0, ...jobs.splice(i, 1))
                  update({ jobs })
                }}
              >
                ↑
              </button>
              <button onClick={() => update({ jobs: c.jobs.filter((x) => x !== a) })}>−</button>
            </details>
          )
        })}
        <button
          onClick={() => update({ jobs: [...c.jobs, job.parse({ equipment: get().selection.at(-1) })] })}
        >
          + JSA
        </button>
      </details>
      <details>
        <summary>{t('Cause analysis', '원인 분석')}</summary>
        <p>
          {t(
            'Review design, communication, workload and management alongside actions.',
            '행동과 함께 설계·전달 오류·피로·관리체계를 검토하세요.',
          )}
        </p>
        {[
          'Direct',
          'Indirect',
          'Management',
          'Why 1',
          'Why 2',
          'Why 3',
          'Why 4',
          'Why 5',
          'Fishbone · equipment',
          'Fishbone · environment',
          'Event tree · outcomes',
          'Fault tree · causes',
          'Bow-tie · barriers',
          'Root cause',
          'Prevention',
        ].map((name, i) => (
          <div key={name}>
            {text(name, c.causes[i] ?? '', (v) =>
              update({
                causes: Array.from({ length: 15 }, (_, j) => (i === j ? v : (c.causes[j] ?? ''))),
              }),
            )}
          </div>
        ))}
      </details>
      <details>
        <summary>{t('Question editor', '문제 편집기')}</summary>
        {c.quiz.map((q, i) => (
          <div key={i}>
            {(['prompt', 'correct', 'wrong', 'why'] as const).map((k) => (
              <div key={k}>
                {text(k, q[k], (v) =>
                  update({ quiz: c.quiz.map((x) => (x === q ? { ...q, [k]: v } : x)) }),
                )}
              </div>
            ))}
          </div>
        ))}
        <button onClick={() => update({ quiz: [...c.quiz, question.parse({})] })}>+ Quiz</button>
      </details>
      <details>
        <summary>{t('Regulation references', '법령 참고 자료')}</summary>
        <p>{t('Unverified · no regulatory thresholds', '검증 필요 · 법정 수치 미제공')}</p>
        {c.rules.map((a, i) => (
          <details key={i}>
            <summary>
              {a.name} v{a.revision} · {a.status}
            </summary>
            <Choice
              name="Category"
              options={categories}
              value={a.category}
              on={(v) =>
                update({
                  rules: c.rules.map((x) => (x === a ? { ...a, category: v as typeof a.category } : x)),
                })
              }
            />
            {(['country', 'name', 'scope', 'article', 'effective', 'asOf', 'source'] as const).map(
              (k) => (
                <div key={k}>
                  {text(k, a[k], (v) =>
                    update({ rules: c.rules.map((x) => (x === a ? { ...a, [k]: v } : x)) }),
                  )}
                </div>
              ),
            )}
            <button onClick={() => update({ rules: [...c.rules, { ...a, revision: a.revision + 1 }] })}>
              + Version
            </button>
          </details>
        ))}
        {[
          '산업안전보건법',
          '산업안전보건법 시행령',
          '산업안전보건법 시행규칙',
          '산업안전보건기준에 관한 규칙',
        ].map((name) => (
          <button
            key={name}
            onClick={() =>
              update({
                rules: [
                  ...c.rules,
                  rule.parse({ name, country: 'KR', source: 'https://www.law.go.kr/법령/' + name }),
                ],
              })
            }
          >
            + {name}
          </button>
        ))}
      </details>
    </>
  )
}
export function Exam() {
  const t = useT(),
    c = useEditor((s) => s.project.training),
    [idx, I] = useState(0),
    [answer, A] = useState(''),
    [start, S] = useState(() => performance.now())
  const bank = [
    ...quiz.map((a) => [
      t(a[0], a[1]),
      t(a[2], a[5] ?? a[2]),
      t(a[3], a[6] ?? a[3]),
      t(a[4], a[7] ?? a[4]),
    ]),
    ...points.map((a, i) => [
      t(a[2], a[3]),
      t(a[0], a[1]),
      t(points[(i + 1) % 6][0], points[(i + 1) % 6][1]),
      a[4],
    ]),
    ...ghs.map((a, i) => [
      'GHS ' + (i + 1),
      t(a[0], a[1]),
      t(ghs[(i + 1) % 9][0], ghs[(i + 1) % 9][1]),
      t('Compare with SDS section 2', 'SDS 2항과 대조'),
    ]),
    ...c.quiz
      .filter((x) => x.correct && x.wrong && x.prompt)
      .map((x) => [x.prompt, x.correct, x.wrong, x.why]),
  ]
  const [q, yes, no, why] = bank[idx % bank.length]
  return (
    <>
      <h3>
        {t('Original practice', '자체 제작 연습 문제')} · {(idx % bank.length) + 1}/{bank.length}
      </h3>
      <p>{t('Not official exam material', '공식 기출·출제기준 미반영')}</p>
      <p>{q}</p>
      {q.startsWith('GHS ') && /^GHS [1-9]$/.test(q) && (
        <img alt="GHS" width="90" src={'/ghs/' + q.slice(4) + '.png'} />
      )}
      {(idx % 2 ? [no, yes] : [yes, no]).map((v, i) => (
        <button
          key={i}
          disabled={!!answer}
          onClick={() => {
            A(v)
            update({
              attempts: [
                ...c.attempts.slice(-1999),
                { prompt: q, ok: v === yes, seconds: (performance.now() - start) / 1000 },
              ],
            })
          }}
        >
          {v}
        </button>
      ))}
      {answer && (
        <p>
          {answer === yes ? '✓' : '✗'} {yes} · {why}
        </p>
      )}
      <button
        onClick={() => {
          I((idx + 1) % bank.length)
          A('')
          S(performance.now())
        }}
      >
        {t('Next', '다음')}
      </button>
      <h3>{t('Review', '복습')}</h3>
      {c.attempts
        .slice(-30)
        .reverse()
        .map((a, i) => (
          <button
            key={i}
            onClick={() => {
              I(
                Math.max(
                  0,
                  bank.findIndex((x) => x[0] === a.prompt),
                ),
              )
              A('')
              S(performance.now())
            }}
          >
            {a.ok ? '✓' : '✗'} {a.prompt} · {a.seconds.toFixed(1)}s
          </button>
        ))}
    </>
  )
}
export function Results({ capture }: { capture: () => string }) {
  const p = useEditor((s) => s.project),
    data = assess(p),
    t = useT()
  return (
    <>
      <p>{disclaimer}</p>
      {Object.entries(data).map(([k, v]) => (
        <div key={k}>
          {k} · {Number(v.toFixed(2))}
          <div style={{ height: 5, background: '#29394a', margin: '4px 0 7px' }}>
            <div
              style={{
                height: 5,
                width: (100 * v) / Math.max(1, ...Object.values(data)) + '%',
                background: k === 'Initial score' ? '#ff9863' : '#46d9bf',
              }}
            />
          </div>
        </div>
      ))}
      <h3>{t('Training report', '교육 보고서')}</h3>
      <Choice
        name=""
        options={reports}
        value={p.training.report || reports[0]}
        on={(report) => update({ report })}
      />
      <div className="bar">
        {['html', 'csv', 'json'].map((ext) => (
          <button key={ext} onClick={() => exportReport(download, p, active?.safety, ext, capture())}>
            {ext.toUpperCase()}
          </button>
        ))}
      </div>
    </>
  )
}
