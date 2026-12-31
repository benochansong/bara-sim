import { useState, useRef } from 'react'
import { useEditor, useT, edit, get } from '../../stores/editor'
import { download } from '../../core/project/actions'
import { example, readCurve, header } from '../../core/lab/sources'
export function CurveFile() {
  const t = useT(),
    project = useEditor((s) => s.project),
    { lab } = project,
    curve = lab.sources?.curve
  const [invalid, warn] = useState(false),
    file = useRef<HTMLInputElement>(null)
  const c = curve ?? example
  async function load(f: File) {
    try {
      if (f.size > 100000) throw Error()
      const points = readCurve(await f.text())
      if (get().project !== project || get().page !== 'lab') return
      edit({
        lab: {
          ...lab,
          sources: { ...lab.sources, curve: points },
          values: {
            ...lab.values,
            benchFlow: (points[Math.floor(points.length / 2)][0] * (lab.values.speedPct ?? 100)) / 100,
          },
        },
      })
      warn(false)
    } catch {
      warn(true)
    }
  }
  return (
    <div className="dy-note lab-source">
      <b>{curve ? t('Imported curve', '외부 성능곡선') : t('Example curve', '예제 성능곡선')}</b>
      <p>
        {c.length} {t('points', '개 시험점')} · {c[0][0]}–{c[c.length - 1][0]} L/s @ 100%
      </p>
      <div className="dy-row">
        <input
          type="file"
          ref={file}
          accept=".csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void load(f)
          }}
        />
        <button onClick={() => file.current?.click()}>{t('Load curve', '곡선 열기')}</button>
        <button onClick={() => download('pump-curve.csv', header + '\r\n' + c.join('\r\n'))}>
          {t('Curve CSV', '곡선 CSV')}
        </button>
        {curve && (
          <button
            onClick={() => {
              edit({
                lab: {
                  ...lab,
                  sources: { ...lab.sources, curve: undefined },
                  values: { ...lab.values, benchFlow: 14, speedPct: 100 },
                },
              })
              warn(false)
            }}
          >
            {t('Use example', '예제 복원')}
          </button>
        )}
      </div>
      {invalid && (
        <p role="alert">
          {t(
            'Check header, 3–500 positive rows, increasing flow, non-increasing head and efficiency ≤ 100%.',
            '헤더와 양수 3~500행, 유량 증가, 양정 비증가, 효율 100% 이하 조건을 확인하세요.',
          )}
        </p>
      )}
    </div>
  )
}
