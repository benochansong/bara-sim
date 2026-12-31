import { useState, useRef } from 'react'
import { useT, useEditor, edit, get } from '../../stores/editor'
import type { Study, Result } from '../../core/lab/model'
import { saveBundle, readBundle } from '../../core/lab/bundle'
import { download } from '../../core/project/actions'
export function PackageActions({ study, result }: { study: Study; result?: Result }) {
  const t = useT(),
    project = useEditor((s) => s.project),
    { lab } = project,
    file = useRef<HTMLInputElement>(null)
  const [status, show] = useState<{ ok: boolean; snapshot: typeof lab }>()
  async function open(f: File) {
    try {
      if (f.size > 4000000) throw Error()
      const { inputs, data } = readBundle(study, await f.text())
      if (get().project !== project || get().page !== 'lab') return
      edit({
        lab: {
          ...lab,
          values: { ...lab.values, ...inputs },
          sources: { meter: lab.sources?.meter, ...data },
        },
      })
      show({ ok: true, snapshot: get().project.lab })
    } catch {
      show({ ok: false, snapshot: lab })
    }
  }
  return (
    <>
      <input
        data-testid="bundle"
        type="file"
        hidden
        accept=".json"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void open(f)
        }}
      />
      <button onClick={() => file.current?.click()}>{t('Load package', '패키지 열기')}</button>
      <button
        disabled={!result}
        onClick={() =>
          result &&
          download('bara-facility.json', saveBundle(study, lab.values, lab.sources ?? {}, result))
        }
      >
        JSON
      </button>
      {status?.snapshot === lab && (
        <div role={status.ok ? 'status' : 'alert'}>
          {status.ok
            ? t('Recalculated · Undo to revert', '재계산 완료 · 실행 취소로 복원')
            : t(
                'Invalid facility file. No changes applied.',
                '잘못된 패키지입니다. 기존 설정을 유지합니다.',
              )}
        </div>
      )}
    </>
  )
}
