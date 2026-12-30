import { useState } from 'react'
import { ArrowRight, Gauge, Thermometer, Zap, Crosshair, Activity, Scale, Boxes } from 'lucide-react'
import type { Result, Cell } from '../../core/electrothermal/engine'
import type { Settings } from '../../core/electrothermal/model'
import { toFEM, type Restraint } from '../../core/electrothermal/fem'
import { edit, go, useT } from '../../stores/editor'
import { fmt, fields, labels } from './labels'

type Metrics = Result['metrics']
export function MetricsStrip({ metrics: m, reference: b }: { metrics: Metrics; reference?: Metrics }) {
  const t = useT()
  const keys = [
    { key: 'maxT', label: t('Peak temperature', '최고 온도'), unit: '°C', k: 1, Icon: Thermometer },
    {
      key: 'maxJ',
      label: t('Peak current density', '최대 전류밀도'),
      unit: 'A/mm²',
      k: 1e-6,
      Icon: Activity,
    },
    { key: 'ohms', label: t('Resistance', '저항'), unit: 'µΩ', k: 1e6, Icon: Gauge },
    { key: 'watts', label: t('Input power', '입력 전력'), unit: 'W', k: 1, Icon: Zap },
  ] as const
  return (
    <div className="et-metrics">
      {keys.map(({ key, label, unit, k, Icon }) => {
        const diff = b ? (m[key] - b[key]) * k : 0
        return (
          <div className="et-box" key={key}>
            <span>
              <Icon />
              {label}
            </span>
            <div data-testid={'value-' + key}>
              {fmt(m[key] * k, key === 'watts' ? 3 : 2)} <small>{unit}</small>
            </div>
            {b && (
              <small data-testid={'diff-' + key}>
                Δ {Math.abs(diff) < 1e-9 ? '0' : (diff > 0 ? '+' : '') + fmt(diff, 3)}{' '}
                {key === 'maxT' ? 'K' : unit}
              </small>
            )}
          </div>
        )
      })}
    </div>
  )
}
function Datum({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="et-datum">
      <span>{label}</span>
      <b>
        {value} <small>{unit}</small>
      </b>
    </div>
  )
}
export function Inspector({
  result: r,
  cell: p,
  model: c,
}: {
  result: Result
  cell: Cell
  model: Settings
}) {
  const t = useT(),
    m = r.metrics,
    meta = labels(t)
  const [restraint, select] = useState<Restraint>('free')
  function transfer() {
    const ask = t(
      'Replace this project’s FEM setup with a plane-stress mesh?',
      '현재 프로젝트의 FEM 설정을 평면응력 메시로 교체할까요?',
    )
    const assumption =
      restraint === 'free'
        ? t('Free expansion with minimal restraints.', '최소 구속으로 팽창을 허용합니다.')
        : t('Axial displacement fixed at both ends.', '양단의 축방향 변위를 고정합니다.')
    if (
      !confirm(
        [
          ask,
          assumption,
          t('Stress-free at ', '무응력 기준 ') + c.ambient + ' °C · ' + r.field.length * 2 + ' CST',
          t(
            'One-way transfer. Undo restores the previous setup.',
            '단방향 전달입니다. 실행 취소로 이전 설정을 복원할 수 있습니다.',
          ),
        ].join('\n'),
      )
    )
      return
    edit({ fem: toFEM(c, r, restraint) })
    go('fem')
  }
  return (
    <div className="et-box et-inspector">
      <h3>
        <Crosshair />
        {t('Cell probe', '셀 측정')}
        <small>
          #{p.i}, {p.j}
        </small>
      </h3>
      <div className="et-position" data-testid="probe">
        X {fmt(p.x * 1000)} · Y {fmt(p.y * 1000)} mm
      </div>
      {fields.map((f) => (
        <Datum key={f} label={meta[f].label} value={fmt(p[f] * meta[f].scale, 3)} unit={meta[f].unit} />
      ))}
      <h3>
        <Scale />
        {t('Balance check', '수지 검증')}
      </h3>
      <Datum label={t('Current in', '입력 전류')} value={fmt(m.input, 3)} unit="A" />
      <Datum label={t('Current out', '출력 전류')} value={fmt(m.output, 3)} unit="A" />
      <Datum
        label={t('Max cell error', '최대 셀 오차')}
        value={m.maxImbalance.toExponential(1)}
        unit="A"
      />
      <Datum label={t('Joule heating', '줄 발열')} value={fmt(m.joule, 4)} unit="W" />
      <Datum label={t('Convection', '대류')} value={fmt(m.convection, 4)} unit="W" />
      <Datum label={t('Terminals', '단자')} value={fmt(m.terminals, 4)} unit="W" />
      <Datum label={t('Residual', '수지 잔차')} value={m.residual.toExponential(1)} unit="W" />
      <h3>
        <Boxes />
        {t('Thermal stress', '열응력')}
      </h3>
      <select
        aria-label={t('Restraint', '구속')}
        value={restraint}
        onChange={(e) => select(e.target.value as Restraint)}
      >
        <option value="free">{t('Free expansion', '자유팽창')}</option>
        <option value="fixed">{t('Both ends fixed in X', '양단 X 방향 구속')}</option>
      </select>
      <p>
        {t('Plane stress · one way', '평면응력 · 단방향')}
        <br />
        {r.field.length * 2} {t('triangles', '삼각형 요소')} · T₀ = {c.ambient} °C
      </p>
      <button className="et-primary" onClick={transfer}>
        {t('Transfer to FEM', 'FEM으로 전달')}
        <ArrowRight />
      </button>
    </div>
  )
}
