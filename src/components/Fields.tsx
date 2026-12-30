import { useT } from '../stores/editor'
import { useTerm } from '../i18n/terms'
import type { V } from '../core/project/model'
export function Num({
  name,
  value,
  on,
  min = -1e6,
  max = 1e6,
  step = 0.1,
}: {
  name: string
  value: number
  on: (v: number) => void
  min?: number
  max?: number
  step?: number
}) {
  const term = useTerm()
  return (
    <label className="spread">
      {term(name)}
      <input
        aria-label={name}
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(value.toFixed(6))}
        onChange={(e) => {
          const v = e.target.valueAsNumber
          if (isFinite(v)) on(Math.min(max, Math.max(min, v)))
        }}
      />
    </label>
  )
}
export function Vector({
  name,
  value,
  on,
  min,
}: {
  name: string
  value: V
  on: (v: V) => void
  min?: number
}) {
  return (
    <div>
      {name}
      <div className="vector">
        {value.map((x, i) => (
          <Num
            key={i}
            name={'XYZ'[i]}
            value={x}
            min={min}
            on={(v) => on(value.map((y, j) => (i === j ? v : y)) as V)}
          />
        ))}
      </div>
    </div>
  )
}
export function Choice({
  name,
  value,
  options,
  on,
}: {
  name: string
  value: string
  options: readonly string[]
  on: (v: string) => void
}) {
  const term = useTerm(),
    t = useT()
  return (
    <label className="spread">
      {term(name)}
      <select value={value} onChange={(e) => on(e.target.value)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {name === 'mode' && x === 'Engineering' ? t(x, '공학 계산') : term(x)}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Check({ name, value, on }: { name: string; value: boolean; on: (v: boolean) => void }) {
  const term = useTerm()
  return (
    <label className="spread">
      {term(name)}
      <input type="checkbox" checked={value} onChange={(e) => on(e.target.checked)} />
    </label>
  )
}
