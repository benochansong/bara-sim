import { useState } from 'react'
import { useT } from '../../stores/editor'
import type { Bus } from '../../core/lab/cases/64'
import type { Field } from '../../core/lab/model'
import { fmt } from '../dynamics/common'
export function sections(fields: Field[]) {
  const headers: Record<string, string> = {
    litres: 'Thermal store|축열조',
    waterSize: 'Reservoir|저수조',
    baseScale: 'Time series|시계열',
    night: 'Rates|단가',
    allowBase: 'Study targets|공급 목표',
    stressBase: 'Stress cases|변동 조건',
    wearRate: 'Valuation|비용 가정',
    gridLimit: 'Grid & outage|계통과 정전',
    hp: 'Heat pump & loads|열펌프·부하',
    diam: 'Pipe & pump|배관·펌프',
    drop: 'Operation|운전',
    flowSet: 'Water supply|급수 설비',
    siteBase: 'Site loads|사업장 부하',
    tolKW: 'Review limits|검토 기준',
    pvRated: 'Solar|태양광',
    saleCap: 'Export|판매',
    packKWh: 'Battery|배터리',
    targetKW: 'Dispatch|전력 제어',
    maxSize: 'Sizing|용량 검토',
    blackoutAt: 'Outage|정전 조건',
  }
  const parts: [string, Field[]][] = []
  for (const f of fields) {
    if (!parts.length || headers[f[0]]) parts.unshift([headers[f[0]] ?? 'Inputs|입력', []])
    parts[0][1].push(f)
  }
  return parts
}
export function Balance({ bus }: { bus: Bus[] }) {
  const [i, seek] = useState(12),
    t = useT(),
    h = bus[i]
  const max = Math.max(0.001, ...bus.map((a) => a.load))
  const total = h.buy + h.pv + h.discharge
  function band(values: [string, number, string][]) {
    return (
      <>
        <div className="bus-scale">
          {values.map(([name, x, color]) => (
            <i key={name} style={{ background: color, width: (total ? (100 * x) / total : 0) + '%' }} />
          ))}
        </div>
        <div className="bus-keys">
          {values.map(([name, x, color]) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name} <b>{fmt(x, 2)}</b>
            </span>
          ))}
        </div>
      </>
    )
  }
  return (
    <div className="dy-box">
      <div className="dy-row">
        <h3>{t('Power balance', '전력 수지')}</h3>
        <b>
          {i}–{i + 1} h · {fmt(total, 2)} kW
        </b>
        {h.offline && <strong>{t('Off grid', '정전')}</strong>}
      </div>
      <small>{t('Hourly demand · select a bar', '시간별 수요 · 막대를 선택하세요')}</small>
      <div className="bus-time">
        {bus.map((a, j) => (
          <button
            key={j}
            title={j + ' h · ' + fmt(a.load, 2) + ' kW'}
            aria-pressed={i === j}
            onClick={() => seek(j)}
          >
            <i
              style={{
                height: (100 * a.load) / max + '%',
                background: a.offline ? '#e29455' : undefined,
              }}
            />
          </button>
        ))}
      </div>
      {band([
        [t('Solar', '태양광'), h.pv, '#ffd173'],
        [t('Grid', '수전'), h.buy, '#65b3ff'],
        [t('Discharge', '방전'), h.discharge, '#69d9c0'],
      ])}
      {band([
        [t('Served', '공급'), h.load - h.shed, '#899cff'],
        [t('Charge', '충전'), h.charge, '#53c792'],
        [t('Export', '송전'), h.sell, '#45b9d0'],
        [t('Curtailed', '제한'), h.curtail, '#fa987d'],
      ])}
      <div className="dy-read">
        <b>
          {t('Stored', '저장량')} {fmt(h.next, 2)} kWh
        </b>
        <span>{fmt(h.fee, 1)} KRW</span>
        <strong>
          {t('Unserved', '미공급')} {fmt(h.shed, 2)} kW
        </strong>
      </div>
    </div>
  )
}
