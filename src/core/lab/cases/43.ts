import { type Study, grid, ensure } from '../model'
import storage, { tank } from './41'
import { inlet } from './42'
export default {
  id: 43,
  name: 'Stratification|다층 축열조',
  note: 'Layer 1 is the top outlet. Upwind transport and constant interlayer conductance.|1층은 맨 위 출구입니다. 상류 차분 및 일정한 층간 전열을 가정합니다.',
  fields: [
    ...storage.fields,
    ...inlet,
    ['bottom', 'Initial bottom|초기 하부', '°C', 25, 1, 98],
    ['mix', 'Layer coupling|층간 전열', 'W/K', 6, 0, 2000],
    ['minutes', 'Duration|시간', 'min', 120, 1, 1440],
  ],
  solve(p) {
    ensure(p.bottom <= p.water, 'Initial top below bottom|초기 상부 온도가 하부보다 낮습니다')
    const ua = tank(p).ua / 8,
      cap = (p.litres * 4180) / 8,
      f = (p.draw * 4180) / 60
    let T = Array.from({ length: 8 }, (_, i) => p.bottom + ((p.water - p.bottom) * i) / 7)
    const energy = () => T.reduce((a, b) => a + b, 0) * cap,
      initial = energy(),
      interval = (p.minutes * 60) / 180
    const sub = Math.max(1, Math.ceil((2 * interval * (ua + f + 2 * p.mix)) / cap)),
      dt = interval / sub
    ensure(sub <= 500, 'Reduce duration or flow|시간이나 유량을 줄이세요')
    let supply = 0,
      loss = 0
    const rows = grid(180, (u, j) => {
      if (j)
        for (let k = 0; k < sub; k++) {
          supply += dt * f * (T[7] - p.feed)
          loss += dt * ua * T.reduce((s, v) => s + v - p.room, 0)
          T = T.map(
            (v, i) =>
              v +
              (dt / cap) *
                (f * ((T[i - 1] ?? p.feed) - v) +
                  p.mix * ((T[i - 1] ?? v) + (T[i + 1] ?? v) - 2 * v) +
                  ua * (p.room - v)),
          )
        }
      return [u * p.minutes, ...T.slice().reverse(), supply / 36e5]
    })
    const residual = (initial - energy() - supply - loss) / 36e5
    ensure(Math.abs(residual) < 1e-6, 'Energy imbalance|열수지 오류')
    return {
      metrics: [
        ['Top|상단', T[7], '°C'],
        ['Bottom|하단', T[0], '°C'],
        ['Net heat|순 공급열', supply / 36e5, 'kWh'],
        ['Residual|잔차', residual, 'kWh'],
      ],
      columns: [
        ['Time|시간', 'min'],
        ...Array.from({ length: 8 }, (_, i): [string, string] => [
          'Layer ' + (i + 1) + '|' + (i + 1) + '층',
          '°C',
        ]),
        ['Net heat|공급열', 'kWh'],
      ],
      rows,
    }
  },
} satisfies Study
