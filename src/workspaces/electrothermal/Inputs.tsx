import { Box, Cable, Snowflake, RotateCcw, Layers } from 'lucide-react'
import { useState } from 'react'
import { grids, preset, settings, shapes, type Settings } from '../../core/electrothermal/model'
import { useT } from '../../stores/editor'
import { name } from './labels'

type NumericKey = { [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings]
type Props = { model: Settings; change: (s: Settings) => void }

export function Inputs({ model: c, change }: Props) {
  const t = useT()
  const [invalid, warn] = useState('')
  function patch(part: Partial<Settings>, label = '') {
    const value = settings.safeParse({ ...c, ...part })
    warn(value.success ? '' : label)
    if (value.success) change(value.data)
    return value.success
  }
  function number(key: NumericKey, label: string, unit: string, locked = false) {
    return (
      <label className="et-number">
        <span>
          {label} <small>{unit}</small>
        </span>
        <input
          type="number"
          step="any"
          readOnly={locked}
          aria-label={label}
          name={key}
          key={key + c[key]}
          defaultValue={c[key]}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = String(c[key])
              e.currentTarget.blur()
            }
          }}
          onBlur={(e) => {
            const v = e.target.valueAsNumber
            if (v !== c[key] && !patch({ [key]: v }, label)) e.target.value = String(c[key])
          }}
        />
      </label>
    )
  }
  const isMetal = c.material !== 'custom'
  return (
    <div className="et-box et-inputs">
      <h3>
        <Box />
        {t('Conductor', '도체 형상')}
        <button
          className="et-reset"
          title={t('Reset example', '예제 초기화')}
          onClick={() => patch(preset(c.shape))}
        >
          <RotateCcw />
        </button>
      </h3>
      <div className="et-shapes">
        {shapes.map((s) => (
          <button key={s} aria-pressed={s === c.shape} onClick={() => patch({ shape: s })}>
            <svg viewBox="0 0 50 24" width="50" height="24" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                d={
                  s === 'neck'
                    ? 'M1 2H17V8H33V2H49V22H33V16H17V22H1Z'
                    : 'M1 2H49V22H1Z' + (s === 'hole' ? 'M25 6a6 6 0 1 0 .01 0Z' : '')
                }
              />
            </svg>
            {name(s, t)}
          </button>
        ))}
      </div>
      {invalid && (
        <div className="et-warn" role="alert">
          {invalid} ·{' '}
          {t('Out of range, previous value restored.', '범위를 벗어나 이전 값을 복원했습니다.')}
        </div>
      )}
      {number('length', t('Length', '길이'), 'mm')}
      {number('width', t('Width', '폭'), 'mm')}
      {number('thickness', t('Thickness', '두께'), 'mm')}
      {c.shape !== 'strip' &&
        number(
          'opening',
          c.shape === 'hole' ? t('Diameter', '지름') : t('Neck width', '축소부 폭'),
          'mm',
        )}
      <label className="et-number">
        {t('Grid', '격자')}
        <select
          value={c.resolution}
          onChange={(e) => patch({ resolution: Number(e.target.value) as Settings['resolution'] })}
        >
          {grids.map(([x, y], i) => (
            <option key={i} value={i}>
              {x} × {y}
            </option>
          ))}
        </select>
      </label>
      <h3>
        <Layers />
        {t('Material', '재료')}
      </h3>
      <select
        aria-label={t('Material', '재료')}
        value={c.material}
        onChange={(e) => patch({ material: e.target.value as Settings['material'] })}
      >
        <option value="copper">{t('Copper', '구리')} · Cu</option>
        <option value="aluminum">{t('Aluminum', '알루미늄')} · Al</option>
        <option value="custom">{t('Custom', '사용자 정의')}</option>
      </select>
      <details key={c.material} open={!isMetal}>
        <summary>{t('Assumed properties at 20 °C', '20 °C 기준 가정 물성')}</summary>
        {number('rho20', 'ρ₂₀', 'nΩ·m', isMetal)}
        {number('coefficient', 'αᵣ', 'K⁻¹', isMetal)}
        {number('k', 'k', 'W/(m·K)', isMetal)}
        {number('E', 'E', 'GPa', isMetal)}
        {number('nu', 'ν', '', isMetal)}
        {number('expansion', 'αₗ', 'µm/(m·K)', isMetal)}
        {number('density', t('Density', '밀도'), 'kg/m³', isMetal)}
      </details>
      <h3>
        <Cable />
        {t('DC supply', '직류 전원')}
      </h3>
      <div className="et-tabs">
        {(['current', 'voltage'] as const).map((d) => (
          <button key={d} aria-pressed={c.drive === d} onClick={() => patch({ drive: d })}>
            {d === 'current' ? t('Current', '정전류') : t('Voltage', '정전압')}
          </button>
        ))}
      </div>
      {c.drive === 'current'
        ? number('amps', t('Current I', '전류 I'), 'A')
        : number('millivolts', t('Voltage V', '전압 V'), 'mV')}
      <h3>
        <Snowflake />
        {t('Cooling', '냉각')}
      </h3>
      {number('ambient', t('Ambient', '주변 온도'), '°C')}
      {number('h', t('Film h', '대류 h'), 'W/(m²·K)')}
      <label className="et-check">
        <input
          type="checkbox"
          checked={c.cooled}
          onChange={(e) => patch({ cooled: e.target.checked })}
        />
        {t('Clamp ends to ambient', '단자 온도를 주변 온도로 고정')}
      </label>
      <p>
        {t(
          'Both faces convect. Other edges are insulated.',
          '양면 대류를 적용하고 나머지 가장자리는 단열합니다.',
        )}
      </p>
    </div>
  )
}
