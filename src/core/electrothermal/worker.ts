import { solve } from './engine'
import { config } from './model'
self.onmessage = ({ data }) => {
  try {
    const { model, baseline } = config.parse(data)
    const result = solve(model, (step, error) => self.postMessage({ step, error }))
    const reference = baseline ? solve(baseline).metrics : undefined
    self.postMessage({ result, reference })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'WORKER' })
  }
}
