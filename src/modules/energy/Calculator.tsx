import { useState } from 'react'
import { Choice, Num } from '../../components/Fields'
import { Data } from '../transportation/Panel'
import { useT } from '../../stores/editor'
const power = { W: 0.001, kW: 1, MW: 1000, GW: 1e6 },
  energy = { Wh: 0.001, kWh: 1, MWh: 1000, GWh: 1e6, J: 1 / 3600000, MJ: 1 / 3.6, GJ: 1000 / 3.6 }
export function Calculator() {
  const [kw, K] = useState(100),
    [time, T] = useState(4),
    [eff, E] = useState(0.9),
    [rate, R] = useState(150),
    [carbon, C] = useState(0.45),
    [unit, U] = useState<keyof typeof power>('kW'),
    [out, O] = useState<keyof typeof energy>('kWh'),
    t = useT()
  const kwh = kw * time
  return (
    <details>
      <summary>{t('Energy calculator', '에너지 계산기')}</summary>
      <Choice
        name="P"
        options={Object.keys(power)}
        value={unit}
        on={(x) => U(x as keyof typeof power)}
      />
      <Num name={unit} value={kw / power[unit]} min={0} max={1e12} on={(x) => K(x * power[unit])} />
      <Num name="h" value={time} on={T} min={0} />
      <Num name="η" value={eff} min={0} max={1} step={0.01} on={E} />
      <Num name="KRW/kWh" value={rate} on={R} min={0} />
      <Num name="kg/kWh" value={carbon} on={C} min={0} />
      <Choice
        name="E"
        options={Object.keys(energy)}
        value={out}
        on={(x) => O(x as keyof typeof energy)}
      />
      <Data
        row={{
          ['Input ' + out]: kwh / energy[out],
          ['Output ' + out]: (kwh * eff) / energy[out],
          'Loss kW': kw * (1 - eff),
          KRW: kwh * rate,
          kg: kwh * carbon,
        }}
      />
    </details>
  )
}
