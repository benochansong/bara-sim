import { explore } from './design'
import { dynamics } from './model'
self.onmessage = ({ data }) => {
  try {
    const rows = explore(dynamics.parse(data), (progress) => self.postMessage({ progress }))
    self.postMessage({ rows })
  } catch {
    self.postMessage({ issue: true })
  }
}
