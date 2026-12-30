import type { Book, Result } from './catalog'
export function batch(
  jobs: Book[],
  progress: (n: number) => void,
  finish: (results: Result[]) => void,
  fail: (message: string) => void,
  limit = 3,
) {
  const workers = new Set<Worker>(),
    timers = new Set<number>(),
    results: Result[] = []
  let next = 0,
    done = 0,
    closed = false
  function cancel() {
    closed = true
    for (const w of workers) w.terminate()
    workers.clear()
    timers.forEach((id) => clearTimeout(id))
    timers.clear()
  }
  function stop(message: string) {
    if (!closed) {
      cancel()
      fail(message)
    }
  }
  function dispatch(w: Worker) {
    if (next === jobs.length || closed) return
    const index = next++,
      timer = window.setTimeout(() => stop('TIMEOUT'), 20000)
    timers.add(timer)
    w.onmessage = (e: MessageEvent<Result>) => {
      if (closed) return
      clearTimeout(timer)
      timers.delete(timer)
      results[index] = e.data
      progress(++done)
      if (done === jobs.length) {
        cancel()
        finish(results)
      } else dispatch(w)
    }
    w.onerror = () => stop('WORKER ERROR')
    w.onmessageerror = () => stop('TRANSFER ERROR')
    w.postMessage({ ...jobs[index], results: [] })
  }
  try {
    for (
      let i = 0;
      i < Math.min(jobs.length, limit, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
      i++
    ) {
      const w = new Worker(new URL('./solve.worker.ts', import.meta.url), { type: 'module' })
      workers.add(w)
      dispatch(w)
    }
  } catch {
    stop('WORKER UNAVAILABLE')
  }
  return cancel
}
export const backend = () => ({
  active: 'TypeScript',
  wasmRuntime: typeof WebAssembly !== 'undefined',
  wasmSolver: false,
})
