import { config } from './model'
import { analyze } from './analysis'
self.onmessage = (e) => {
  try {
    const result = analyze(config.parse(e.data.c), e.data.task, (progress) =>
      self.postMessage({ progress }),
    )
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) })
  }
}
