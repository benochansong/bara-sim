import { flow } from '../cfd/flow'
import { preset } from '../cfd/model'
import { output } from '../cfd/post'
import { radiation, exchanger } from '../../modules/building/calculations'
import { ode } from '../numerical/ode'
import { balance } from '../multiphysics/scheduler'
import { finite, check, count, type M, type V } from '../numerical/scalar'
import { config, type Config } from './model'
export type Result = {
  data: Record<string, number>
  history: M
  temperature: V
  u: V
  v: V
  qx: V
  qy: V
  ms: number
}
export function run(c: Config, progress: (i: number) => void = () => {}): Result {
  const start = performance.now()
  config.parse(c)
  const { cold, hot, initial, n, L, H, depth, k, rho, cp, steps, kind, dt, area } = c
  check(
    Math.min(cold, hot, initial) > -273.15 && Math.min(k, rho, cp, L, H, depth, dt, area) > 0,
    'INVALID PROPERTIES',
  )
  count(steps, 20000)
  const r: Result = { data: {}, history: [], temperature: [], u: [], v: [], qx: [], qy: [], ms: 0 }
  if (kind === 'Exchanger') {
    const s = exchanger(hot, cold, c.hotFlow, c.coldFlow, c.UA, c.parallel)
    r.data = {
      hotOutC: s.hot,
      coldOutC: s.cold,
      heatW: s.q,
      efficiency: s.eff,
      lmtdK: s.lmtd,
      balanceW: c.hotFlow * 4180 * (hot - s.hot) - c.coldFlow * 4180 * (s.cold - cold),
    }
  } else if (kind === 'Wall') {
    check(c.h1 > 0 && c.h2 > 0 && c.layers.every(([d, k]) => d > 0 && k > 0), 'INVALID RESISTANCE')
    const resistances = [1 / c.h1, ...c.layers.map(([d, k]) => d / k), 1 / c.h2],
      R = resistances.reduce((s, v) => s + v, 0),
      flux = (hot - cold) / R
    let temp = hot
    r.history.push([0, temp])
    resistances.forEach((v, i) => {
      temp -= flux * v
      r.history.push([i + 1, temp])
    })
    r.data = {
      U: 1 / R,
      fluxWm2: flux,
      heatW: area * flux,
      hotSurfaceC: r.history[1][1],
      coldSurfaceC: r.history.at(-2)![1],
      closureK: temp - cold,
    }
  } else if (kind === 'Cooling') {
    check(c.h1 >= 0 && c.mass > 0 && c.emissivity >= 0 && c.emissivity <= 1, 'INVALID SURFACE')
    const loss = (t: number) => [c.h1 * area * (t - cold), radiation(c.emissivity, area, t, cold)]
    const state = ode(
      (_, [t]) => {
        const [conv, rad] = loss(t)
        return [(c.power - conv - rad) / c.mass / cp, conv, rad]
      },
      [initial, 0, 0],
      0,
      steps * dt,
      dt,
      'Adaptive',
      1e-6,
      1e-10,
      dt,
    )
    const [final, convectionJ, radiationJ] = state.solution,
      storedJ = c.mass * cp * (final - initial)
    check(
      state.points.every((p) => p[1] > -273.15),
      'NONPHYSICAL TEMPERATURE',
    )
    r.history = state.points.filter(
      (_, i) => !(i % Math.ceil(state.points.length / 500)) || i === state.points.length - 1,
    )
    r.data = {
      finalC: final,
      convectionJ,
      radiationJ,
      storedJ,
      balanceJ: balance(c.power * dt * steps, convectionJ, radiationJ, storedJ),
    }
  } else {
    count(n, 80)
    check(n >= 6 && n * n * steps <= 1e7, 'GRID LIMIT')
    const cavity = kind === 'Cavity',
      alpha = k / (rho * cp),
      dx = L / n,
      dy = H / n,
      s = n + 2,
      N = s * s,
      volume = dx * dy * depth,
      capacity = rho * cp * volume,
      T0 = (hot + cold) / 2
    if (cavity)
      check(
        c.beta >= 0 &&
          c.gravity >= 0 &&
          c.mu > 0 &&
          c.beta * (Math.max(initial, cold, hot) - Math.min(initial, cold, hot)) < 0.1,
        'BOUSSINESQ LIMIT',
      )
    let T = new Float64Array(N).fill(initial - T0),
      next = T.slice()
    const fluid = cavity
      ? flow(
          {
            ...preset(4),
            speed: 0,
            nx: n,
            ny: n,
            L,
            H,
            depth,
            rho,
            mu: c.mu,
            dt,
            diffusion: alpha,
            tolerance: 1e-7,
            max: 1000,
          },
          (a, b) => (c.gravity * c.beta * (T[a] + T[b])) / 2,
        )
      : undefined
    const u = fluid?.u ?? new Float64Array(N),
      v = fluid?.v ?? new Float64Array(N)
    const cap = Math.min(dt, 0.2 / (alpha * (1 / dx ** 2 + 1 / dy ** 2)))
    let time = 0,
      leftJ = 0,
      rightJ = 0,
      storedJ = 0,
      local = 0,
      maxSpeed = 0
    for (let step = 1; step <= steps; step++) {
      const state = fluid?.step(cap),
        h = state?.dt ?? cap
      local = Math.max(local, state?.local ?? 0)
      let left = 0,
        right = 0,
        sum = 0
      for (let j = 1; j <= n; j++)
        for (let i = 1; i <= n; i++) {
          const a = i + j * s,
            z = T[a],
            w = i === 1 ? 2 * (hot - T0) - z : T[a - 1],
            e = i === n ? 2 * (cold - T0) - z : T[a + 1],
            b = j === 1 ? z : T[a - s],
            t = j === n ? z : T[a + s]
          const adv =
            (u[a + 1] * (u[a + 1] >= 0 ? z : e) - u[a] * (u[a] >= 0 ? w : z)) / dx +
            (v[a + s] * (v[a + s] >= 0 ? z : t) - v[a] * (v[a] >= 0 ? b : z)) / dy
          const value = finite(
            z +
              h *
                (alpha * ((w + e - 2 * z) / dx ** 2 + (b + t - 2 * z) / dy ** 2) -
                  adv +
                  c.generation / (rho * cp)),
          )
          check(value + T0 > -273.15 && (!cavity || c.beta * Math.abs(value) < 0.1), 'TEMPERATURE RANGE')
          next[a] = value
          sum += value
          if (i === 1) left += ((k * (w - z)) / dx) * dy * depth
          if (i === n) right += ((k * (z - e)) / dx) * dy * depth
        }
      ;[T, next] = [next, T]
      time += h
      leftJ += h * left
      rightJ += h * right
      storedJ = capacity * (sum - n * n * (initial - T0))
      if (step % Math.ceil(steps / 200) === 0 || step === steps) {
        r.history.push([time, T0 + sum / n / n, left, right])
        progress((100 * step) / steps)
      }
    }
    if (fluid) {
      const data = output(fluid, { ...preset(4), nx: n, ny: n, L, H }).data
      r.u = data.u
      r.v = data.v
      maxSpeed = Math.max(...data.speed)
    }
    for (let j = 1; j <= n; j++)
      for (let i = 1; i <= n; i++) {
        const a = i + j * s,
          z = T[a]
        r.temperature.push(T0 + z)
        r.qx.push(
          (-k *
            ((i === n ? 2 * (cold - T0) - z : T[a + 1]) - (i === 1 ? 2 * (hot - T0) - z : T[a - 1]))) /
            (2 * dx),
        )
        r.qy.push((-k * ((j === n ? z : T[a + s]) - (j === 1 ? z : T[a - s]))) / (2 * dy))
      }
    const generatedJ = c.generation * L * H * depth * time,
      balanceJ = balance(leftJ + generatedJ, rightJ, 0, storedJ)
    check(
      Math.abs(balanceJ) <
        1e-7 * (1 + Math.abs(leftJ) + Math.abs(rightJ) + Math.abs(generatedJ) + Math.abs(storedJ)),
      'ENERGY BALANCE',
    )
    r.data = {
      time,
      alpha,
      meanC: r.history.at(-1)![1],
      minC: Math.min(...r.temperature),
      maxC: Math.max(...r.temperature),
      leftJ,
      rightJ,
      generatedJ,
      storedJ,
      balanceJ,
    }
    if (cavity)
      Object.assign(r.data, {
        maxSpeed,
        local,
        Ra: (c.gravity * c.beta * Math.abs(hot - cold) * H ** 3) / ((alpha * c.mu) / rho),
        Pr: (c.mu * cp) / k,
      })
  }
  Object.values(r.data).forEach(finite)
  r.ms = performance.now() - start
  return r
}
