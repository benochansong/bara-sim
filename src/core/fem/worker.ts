import { analyze } from './studies'
import { config } from './model'
self.onmessage = (e) => {
  try {
    const report = analyze(config.parse(e.data.c), e.data.task, (progress) =>
      self.postMessage({ progress }),
    )
    JSON.stringify(report, (_, v) => {
      if (typeof v === 'number' && !Number.isFinite(v)) throw Error('NUMERICAL FAILURE')
      return v
    })
    self.postMessage({ report })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'SOLVER FAILURE' })
  }
}
