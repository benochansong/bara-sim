import { useEffect, useState } from 'react'
import { get, set, useEditor } from '../../stores/editor'
import { errorCodes, type Config, type Issue } from '../../core/electrothermal/model'
import type { Result } from '../../core/electrothermal/engine'

type Answer = { result: Result; reference?: Result['metrics'] }
type Message = Answer | { step: number; error: number } | { error: string }
type State = Partial<Answer> & { config: Config; issue?: Issue; step?: number; error?: number }

export function useSolve(config: Config) {
  const running = useEditor((s) => s.run === 'running')
  const [state, update] = useState<State>({ config })
  // Recompute after project restore, edits and history traversal. A stop alone never restarts a job.
  useEffect(() => {
    set({ run: 'running' })
  }, [config])
  useEffect(() => {
    if (!running) return
    let worker: Worker | undefined
    const current = () =>
      get().page === 'electrothermal' &&
      get().project.electrothermal === config &&
      get().run === 'running'
    function finish(data: Partial<State>) {
      if (!current()) return
      update({ config, ...data })
      set({ run: 'ready' })
    }
    update({ config })
    const timeout = setTimeout(() => finish({ issue: 'TIMEOUT' }), 30000)
    try {
      worker = new Worker(new URL('../../core/electrothermal/worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onerror = (event) => {
        event.preventDefault()
        finish({ issue: 'WORKER' })
      }
      worker.onmessage = ({ data }: MessageEvent<Message>) => {
        if (!current()) return
        if ('step' in data) update({ config, ...data })
        else if ('result' in data) finish(data)
        else finish({ issue: errorCodes.find((k) => k === data.error) ?? 'WORKER' })
      }
      worker.postMessage(config)
    } catch {
      finish({ issue: 'WORKER' })
    }
    return () => {
      clearTimeout(timeout)
      worker?.terminate()
    }
  }, [config, running])
  const visible = state.config === config ? state : undefined
  return {
    running,
    result: !running ? visible?.result : undefined,
    reference: visible?.reference,
    issue: visible?.issue,
    step: visible?.step,
    error: visible?.error,
  }
}
