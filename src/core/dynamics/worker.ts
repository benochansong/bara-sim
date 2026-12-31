import { dynamics } from './model'
import { transient } from './transient'
self.onmessage = ({ data }) => {
  try {
    const c = dynamics.parse(data)
    self.postMessage({ trace: transient(c) })
  } catch (e) {
    self.postMessage({ issue: e instanceof Error ? e.message : 'MODEL' })
  }
}
