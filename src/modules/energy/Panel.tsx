import { Calculator } from './Calculator'
import { useTerm } from '../../i18n/terms'
const examplesKo =
  '태양광 기초|옥상 태양광|100kW 태양광 단지|1MW 태양광 단지|태양 추적|풍력 발전|태양광·풍력 복합|수력 발전|양수 저장|수소 에너지 변환|배터리 저장|주거 마이크로그리드|산업 스마트그리드|데이터센터 재생 전력|전기차 충전망|로보택시 충전망|버티포트 전력|지역 발전사업|고흥 녹색에너지 가상망|통합 에너지 도시'.split(
    '|',
  )
import { edit, set, useEditor, useT } from '../../stores/editor'
import { change, select, useSelected, download } from '../../core/project/actions'
import { active, live } from '../../core/simulation/Runtime'
import { Analysis } from '../../components/Analysis'
import { params } from '../../components/Parameters'
import { Data, Link } from '../transportation/Panel'

import { useEffect, useState, useRef } from 'react'
import { Vector } from '../../components/Fields'
import {
  solar,
  wind,
  hydro,
  hydrogen,
  storage,
  thermal,
  network,
  loads,
  grid,
  profile,
  power,
  finance,
  type Kind,
  type Unit,
  type Grid,
} from './catalog'
import { unit, names, example } from './design'
import { fit, turbine } from './models'
import type { V } from '../../core/project/model'
import type { batch } from './engine'
export const energyTabs = [
  'Energy',
  'Solar',
  'Wind',
  'Hydro',
  'Hydrogen',
  'Storage',
  'Power Plant',
  'Grid',
  'Microgrid',
  'EMS',
  'Business',
  'Analysis',
  'Experiment',
].map((x, i) => [
  x,
  '에너지 태양광 풍력 수력 수소 저장 발전소 전력망 마이크로그리드 에너지관리 사업 분석 실험'.split(' ')[
    i
  ],
])
function load(i: number) {
  const { objects, world, control, training, factory, fluid, mobility, climate, sky, grid, view } =
    example(i)
  set({ run: 'ready' })
  edit(
    {
      objects,
      world,
      control,
      training,
      factory,
      fluid,
      mobility,
      climate,
      sky,
      grid,
      view: { ...view, eye: i >= 14 && i !== 17 ? [65, 54, 80] : [32, 25, 38], target: [0, 4, 0] },
    },
    [objects[1].id],
  )
}
export function EnergyLibrary() {
  const term = useTerm()
  const { project: p } = useEditor(),
    t = useT(),
    [pos, P] = useState<V>([0, 0, 0])
  function add(k: Kind) {
    const a = unit(k, pos, p.objects.find((x) => x.power?.role === 'Bus')?.id)
    edit({ objects: [...p.objects, a] }, [a.id])
    P([pos[0] + 7, pos[1], pos[2]])
  }
  return (
    <>
      <details>
        <summary>{t('Placement', '배치')}</summary>
        <Vector name="XYZ" value={pos} on={P} />
      </details>
      {[solar, wind, hydro, hydrogen, storage, thermal, network, loads].map((group, i) => (
        <details key={i}>
          <summary>
            {i === 7 ? t('Demand', '부하') : t(...(energyTabs[i + 1] as [string, string]))}
          </summary>
          {group.map((k) => (
            <button key={k} onClick={() => add(k)}>
              + {term(k)}
            </button>
          ))}
        </details>
      ))}
      <details open>
        <summary>{t('Presets · replace scene', '예제 · 장면 교체')}</summary>
        {names.map((x, i) => (
          <button key={x} onClick={() => load(i)}>
            {t(x, examplesKo[i])}
          </button>
        ))}
      </details>
    </>
  )
}
export function EnergyMap() {
  const { project: p, selection } = useEditor(),
    e = active?.energy
  live((s) => s.data)
  const all = p.objects.filter((x) => x.power && x.power.role !== 'Concept'),
    buses = all.filter((o) => o.power?.role === 'Bus'),
    items = all.filter((o) => o.power?.role !== 'Bus'),
    width = Math.max(640, items.length * 98),
    gap = width / (items.length || 1)
  return (
    <svg style={{ height: '29%', background: '#081522' }} viewBox={'0 0 ' + width + ' 178'}>
      {buses.map((o, i) => (
        <g key={o.id} onClick={() => select(o.id)}>
          <path d={'M20 ' + (20 + i * 17) + ' H' + (width - 20)} stroke="#4a89ac" strokeWidth={3} />
          <text x={20} y={16 + i * 17} fontSize="11" fill="#9acde6">
            {o.name} · {o.id.slice(0, 4)}
          </text>
        </g>
      ))}
      {items.map((o, i) => {
        const index = buses.findIndex((x) => x.id === o.power!.bus),
          x = (i + 0.5) * gap,
          v = e?.values.get(o.id),
          kw = v?.['Bus kW'] ?? v?.['Transfer kW'] ?? 0,
          color =
            index < 0 || !o.power!.enabled || (v?.['Missing kW'] ?? 0) > 1e-6
              ? '#ff7b78'
              : kw < 0
                ? '#fbc175'
                : kw > 0
                  ? '#46ddbc'
                  : '#82a4bd'
        return (
          <g key={o.id} onClick={() => select(o.id)} style={{ cursor: 'pointer' }}>
            {index >= 0 && (
              <path
                d={'M' + x + ' ' + (20 + index * 17) + ' V108'}
                stroke={color}
                strokeWidth={Math.min(6, 1 + Math.log10(1 + Math.abs(kw)))}
              />
            )}
            <text x={x} y={86} textAnchor="middle" fontSize={20} fill={color}>
              {kw > 0 ? '▲' : kw < 0 ? '▼' : '–'}
            </text>
            <rect
              x={x - 46}
              y={107}
              width={92}
              height={58}
              rx="6"
              fill="#12293d"
              stroke={selection.includes(o.id) ? 'white' : color}
            />
            <text textAnchor="middle" x={x} y={126} fontSize={12} fill="white">
              {o.power!.role}
            </text>
            <text textAnchor="middle" x={x} y={144} fontSize={12} fill={color}>
              {kw.toFixed(2)} kW
            </text>
            <text textAnchor="middle" x={x} y={158} fontSize={10} fill="#aac4d4">
              {o.name.slice(0, 15)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
const labs = [
  'PV · G × A × η',
  'Tilt · cos θ',
  'Shade · 9 rays',
  'Wind · v³',
  'Hydro · ρgQHη',
  'H₂ · kWh/kg',
  'Charge · Pηt',
  'Discharge · Pt/η',
  'Line · I²R',
  'Transformer · V₁/V₂',
  'Dispatch · ΔP',
  'Island · unmet kWh',
  'IT + cooling',
  'EV · kWh',
  'UAM · peak kW',
  'LCOE · PV cost / PV kWh',
  'Region · local / demand',
]
type Report = ReturnType<typeof batch>
export function EnergyPanel({ tab }: { tab: string }) {
  const translate = useTerm()
  const { project: p } = useEditor(),
    t = useT(),
    g = p.grid,
    e = active?.energy,
    data = live((x) => x.data),
    all = p.objects.filter((x) => x.power),
    o = useSelected() ?? all[0],
    u = o?.power,
    buses = all.filter((x) => x.power?.role === 'Bus')
  const config = (x: Partial<Grid>) => edit({ grid: { ...g, ...x } }),
    f = params(grid, g, config),
    update = (x: Partial<Unit>) => change(o, { power: { ...u!, ...x } }),
    v = u ? params(power, u, update) : undefined
  const [report, result] = useState<Report>(),
    [base, compare] = useState<Report>(),
    [busy, B] = useState(false),
    worker = useRef<Worker | null>(null)
  useEffect(() => () => worker.current?.terminate(), [])
  useEffect(() => {
    result(undefined)
    worker.current?.terminate()
    B(false)
  }, [p.id, p.objects, g])
  function run() {
    const w = new Worker(new URL('./batch.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    B(true)
    const stop = () => {
      B(false)
      w.terminate()
    }
    w.onerror = () => {
      stop()
      alert(t('Batch failed', '계산 실패'))
    }
    w.onmessage = ({ data: r }) => {
      stop()
      if (r.error) alert(r.error)
      else result(r)
    }
    w.postMessage({ project: p, inputs: e?.inputs ?? {} })
  }
  const group: Record<string, string[]> = {
    Solar: ['PV'],
    Wind: ['Wind'],
    Hydro: ['Hydro', 'Pump'],
    Hydrogen: ['Hydrogen'],
    Storage: ['Pump', 'Battery', 'Hydrogen'],
    'Power Plant': ['Thermal'],
    EMS: ['Load'],
  }
  const warnings = [...(e?.warnings ?? [])]
  return (
    <>
      <small>
        {t(
          'Educational · radial balance · synthetic weather & tariffs',
          '교육용 방사형 수급 계산 · 가상 날씨와 요금',
        )}
      </small>
      {warnings.map((x) => (
        <p key={x} style={{ color: '#ff907c' }}>
          {translate(x)}
        </p>
      ))}
      {tab === 'Analysis' ? (
        <>
          <button onClick={() => download('energy.json', JSON.stringify({ samples: data, report }))}>
            JSON
          </button>
          <Analysis />
        </>
      ) : tab === 'Experiment' ? (
        <>
          <p>
            {t(
              'Load a scene, change the indicated input, then Run. Compare the live reading with the original run or keep a period baseline.',
              '예제를 열고 표시된 변수를 바꾼 뒤 실행하세요. 실시간 결과 또는 기간 분석의 비교 기준으로 차이를 확인하세요.',
            )}
          </p>
          {labs.map((x, i) => (
            <button
              key={x}
              onClick={() => load([0, 2, 1, 5, 7, 9, 10, 11, 2, 2, 12, 11, 13, 14, 16, 17, 18][i])}
            >
              {x}
              <br />
              <small>
                {
                  [
                    'DNI → DC kW',
                    'tilt → POA',
                    'shade → AC kW',
                    'wind MS → kW',
                    'flow → kW',
                    'kWh/kg → kg',
                    'charge Eff → SOC',
                    'reserve → discharge',
                    'ohm Km → loss',
                    'turns → secondary',
                    'policy → import',
                    'SOC → unserved',
                    'IT → facility',
                    'EV → peak',
                    'chargers → import',
                    'discount → NPV',
                    'ESS → self-supply',
                  ][i]
                }
              </small>
            </button>
          ))}
        </>
      ) : (
        <>
          {f('mode split')}
          {tab === 'Energy' && <Calculator />}
          {['Energy', 'Business', 'EMS'].includes(tab) && (
            <>
              <h3>{t('Independent batch', '독립 기간 분석')}</h3>
              <small>
                {t(
                  'Live loads held at snapshot · annualized KRW · no taxes or grants',
                  '연동 부하는 시작 시점 고정 · 연환산 원화 · 세금과 보조금 제외',
                )}
              </small>
              {f('hours interval')}
              <div>
                {[1, 24, 168, 720, 8760].map((hours) => (
                  <button key={hours} onClick={() => config({ hours })}>
                    {hours}h
                  </button>
                ))}
              </div>
              <button disabled={busy} onClick={run}>
                {busy ? '…' : t('Calculate period', '기간 계산')}
              </button>
              {report && (
                <>
                  <h3>{t('Batch result', '기간 결과')}</h3>
                  {report.warnings.join(' · ')}
                  <button onClick={() => compare(report)}>{t('Keep baseline', '비교 기준 지정')}</button>
                  <button onClick={() => download('period.json', JSON.stringify(report))}>
                    Period JSON
                  </button>
                  <Data row={report.finance} />
                  {report.finance['IRR %'] === undefined && <small>IRR — unavailable / ambiguous</small>}
                  {report.finance.LCOE === undefined && <small>LCOE — no generation</small>}
                  <svg width="100%" viewBox="0 0 240 90">
                    {report.months.map((k, i) => {
                      const h = (k * 75) / Math.max(1, ...report.months)
                      return (
                        <rect key={i} x={i * 20} y={80 - h} width={16} height={h} fill="#39c8b5">
                          <title>
                            {i + 1} · {k.toFixed(1)} kWh
                          </title>
                        </rect>
                      )
                    })}
                  </svg>
                  <small>Jan – Dec · kWh</small>
                  {base && (
                    <Data
                      row={{
                        'Δ NPV': report.finance.NPV - base.finance.NPV,
                        'Δ import kWh': report.summary['Import kWh'] - base.summary['Import kWh'],
                        'Δ unmet kWh': report.summary['Unserved kWh'] - base.summary['Unserved kWh'],
                      }}
                    />
                  )}
                  <details>
                    <summary>kW / kWh</summary>
                    <Data row={report.summary} />
                  </details>
                </>
              )}
            </>
          )}
          {tab === 'Business' && (
            <>
              {params(finance, g.finance, (x) => config({ finance: { ...g.finance, ...x } }))()}
              {(['source', 'asOf'] as const).map((k) => (
                <label key={k}>
                  {k}
                  <input
                    value={g.finance[k]}
                    onChange={(evt) => config({ finance: { ...g.finance, [k]: evt.target.value } })}
                  />
                </label>
              ))}
            </>
          )}
          {['Energy', 'Solar', 'Wind', 'Hydro'].includes(tab) && (
            <details open={tab !== 'Energy'}>
              <summary>{t('Weather · 365 days', '기상 · 365일')}</summary>
              {f('latitude longitude zone day hour density direction speed')}
              {params(profile, g.weather, (x) => config({ weather: { ...g.weather, ...x } }))()}
              <small>CSV · dni,windMS,tempC,cloud,demand,flow · hourly from 00:00</small>
              <input
                style={{ width: '100%' }}
                type="file"
                accept=".csv"
                onChange={async (evt) => {
                  const file = evt.target.files?.[0]
                  if (!file) return
                  try {
                    const [header, ...lines] = (await file.text()).trim().split(/\r?\n/)
                    if (
                      header !== 'dni,windMS,tempC,cloud,demand,flow' ||
                      !lines.length ||
                      lines.length > 8784
                    )
                      throw Error()
                    config({
                      rows: lines.map((line) => {
                        const fields = line.split(',')
                        if (fields.length !== 6 || fields.some((v) => !v.trim())) throw Error()
                        return profile.parse(
                          Object.fromEntries(header.split(',').map((k, i) => [k, Number(fields[i])])),
                        )
                      }),
                    })
                  } catch {
                    alert(t('Invalid profile', '잘못된 형식'))
                  }
                }}
              />
              <button onClick={() => config({ rows: [] })}>Clear CSV ({g.rows.length})</button>
            </details>
          )}
          {['Microgrid', 'Grid', 'EMS', 'Energy'].includes(tab) &&
            f('policy importKW exportKW peakKW response gridKgKWh')}
          {all
            .filter((a) => !group[tab] || group[tab].includes(a.power!.role))
            .map((x) => (
              <button key={x.id} onClick={() => select(x.id)}>
                {x.name} · {x.id.slice(0, 4)}
              </button>
            ))}
          {u && v && (
            <>
              <h3>{translate(o.name)}</h3>
              {u.role === 'Concept' ? (
                <small>
                  {t(
                    'Visualization only · use integrated unit or branch settings',
                    '시각화 전용 · 통합 설비 또는 분기 설정 사용',
                  )}
                </small>
              ) : (
                <>
                  {v('enabled')}
                  {u.role !== 'Bus' && (
                    <Link name="Bus" items={buses} value={u.bus} on={(bus) => update({ bus })} />
                  )}
                  {u.role === 'Tie' && (
                    <>
                      <Link
                        name="To"
                        value={u.to}
                        items={buses.filter((x) => x.id !== u.bus)}
                        on={(to) => update({ to })}
                      />
                      {v('primaryV reactance lineKW')}
                      <small>DC · lossless · limit warning only</small>
                    </>
                  )}
                  {tab === 'Grid' && u.role !== 'Tie' && (
                    <>
                      <small>Balanced AC · PF 1 · DC angle estimate only</small>
                      {v('branch lengthKm ohmKm reactance primaryV turns lineKW transformEff')}
                    </>
                  )}
                  {u.role === 'PV' && (
                    <>
                      <small>STC 1000 W/m² · 25 °C · γ /°C · 3D ≤100</small>
                      {v(
                        'panel areaM2 pvEff count ratedKW eff gamma tracking tilt azimuth trackW shade siteM2 spacingM aisles',
                      )}
                      <button
                        onClick={() => update({ count: Math.min(1e6, fit(u)) })}
                        disabled={!fit(u)}
                      >
                        Fit · {fit(u)}
                      </button>
                      <Data row={{ 'DC STC kW': u.areaM2 * u.pvEff * u.count }} />
                    </>
                  )}
                  {u.role === 'Wind' && (
                    <>
                      <small>Betz · Cp ≤ 16/27</small>
                      <button
                        onClick={() => {
                          const copies = Array.from({ length: 3 }, (_, j) =>
                            unit(
                              'Wind Turbine',
                              [
                                o.position[0] + (j + 1) * (u.diameterM + u.spacingM),
                                o.position[1],
                                o.position[2],
                              ],
                              u.bus,
                              u,
                            ),
                          )
                          edit({ objects: [...p.objects, ...copies] })
                        }}
                      >
                        {t('Add 3 turbines · no wake', '풍력 3기 추가 · 후류 제외')}
                      </button>
                      {v('spacingM')}
                      {v('ratedKW diameterM hubM blades cp eff cutIn ratedMS cutOut curve')}
                      <svg viewBox="0 0 260 100" width="100%">
                        <polyline
                          points={Array.from(
                            { length: 121 },
                            (_, i) =>
                              i * 2 +
                              ',' +
                              (95 - (90 * turbine(u, g.density, i / 3)) / Math.max(1, u.ratedKW)),
                          ).join(' ')}
                          fill="none"
                          stroke="#38cbbc"
                          strokeWidth="2"
                        />
                      </svg>
                      <small>0 – 40 m/s · kW</small>
                    </>
                  )}
                  {u.role === 'Load' && v('source priority baseKW peakKW')}
                  {u.role === 'Hydro' && v('headM flowM3s volumeM3 inflow eff ratedKW')}
                  {u.role === 'Thermal' && v('heatKW eff ratedKW recovery fuelKgKWh')}
                  {['Pump', 'Hydrogen', 'Battery'].includes(u.role) && (
                    <>
                      {u.role === 'Pump' ? v('headM volumeM3') : v('capacityKWh')}
                      {v(
                        'soc health reserve ratedKW chargeKW dischargeKW chargeEff dischargeEff pcsIn pcsOut standbyKW',
                      )}
                      {u.role === 'Hydrogen' && v('basis kWhKg recovery')}
                      {u.role === 'Battery' && v('fadeCycle fadeYear')}
                    </>
                  )}
                  <Data row={e?.values.get(o.id) ?? {}} />
                </>
              )}
            </>
          )}
          <h3>{t('Live balance', '실시간 수급')}</h3>
          <Data row={e?.summary ?? {}} />
        </>
      )}
    </>
  )
}
