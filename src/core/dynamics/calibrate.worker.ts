import { calibrate } from './calibration'
import { dynamics } from './model'
self.onmessage = ({ data }) => {
  try {
    const result = calibrate(dynamics.parse(data), (count, total) =>
      self.postMessage({ progress: count / total }),
    )
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({ issue: error instanceof Error ? error.message : 'MODEL' })
  }
}
