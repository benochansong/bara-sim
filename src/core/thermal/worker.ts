import { run } from './engine'
self.onmessage = (e) => {
  try {
    const result = run(e.data, (progress) => self.postMessage({ progress }))
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
