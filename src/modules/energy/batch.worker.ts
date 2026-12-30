import { batch } from './engine'
self.onmessage = (e) => {
  try {
    self.postMessage(batch(e.data.project, e.data.inputs))
  } catch (err) {
    self.postMessage({ error: String(err) })
  }
}
