import { check } from '../numerical/scalar'
import type { Response } from './transient'

export function pose(r: Response, t: number) {
  const dt = r.time[1],
    end = r.time.length - 1
  check(t >= 0 && t <= r.time[end] && r.tracks.length > 0, 'TIME')
  const i = Math.min(end - 1, Math.floor(t / dt)),
    u = t / dt - i
  // Cubic Hermite interpolation uses both Newmark endpoint velocities.
  return r.tracks.map(({ x, v }) => {
    const delta = x[i + 1] - x[i],
      s = dt * v[i],
      q = 3 * delta - 2 * s - dt * v[i + 1],
      k = s + dt * v[i + 1] - 2 * delta
    return { x: x[i] + u * (s + u * (q + u * k)), v: (s + u * (2 * q + 3 * k * u)) / dt }
  })
}
export function modePose(mode: Response['modal'][number], t: number) {
  const max = Math.max(...mode.shape.map(Math.abs))
  return mode.shape.map((v) => (v * Math.cos(mode.w * t)) / max)
}
export function motionCSV(r: Response) {
  const header = ['t_s', ...r.tracks.flatMap((_, i) => ['x' + (i + 1) + '_m', 'v' + (i + 1) + '_m_s'])]
  return [
    header.join(','),
    ...r.time.map((time, i) => [time, ...r.tracks.flatMap((a) => [a.x[i], a.v[i]])].join(',')),
  ].join('\r\n')
}
