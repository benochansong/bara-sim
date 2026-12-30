import { useState } from 'react'
import { useEditor, useT, edit, set, get } from '../../stores/editor'
import { select, change, useSelected, batch } from '../../core/project/actions'
import { id, type Item } from '../../core/project/model'
import { active, live } from '../../core/simulation/Runtime'
import { Check, Choice, Num, Vector } from '../../components/Fields'
import { Analysis } from '../../components/Analysis'
import {
  rooms,
  walls,
  air,
  ducts,
  cooling,
  heating,
  dc,
  water,
  modes,
  strategies,
  materials,
  layer,
  climate,
  building,
  has,
  type Climate,
  type Unit,
} from './catalog'
import { dimensions, zone, type Element } from './engine'
import { component, preset, presets, duplicate, type Kind } from './design'
import { cad, weatherCSV } from './import'
import { cycle, humidity, psychro, uValue, radiation } from './calculations'
export const buildingTabs = [
  ['Building', '건물'],
  ['Architecture', '건축'],
  ['HVAC', '공조'],
  ['Cooling', '냉방'],
  ['Heating', '난방'],
  ['Plumbing', '급배수'],
  ['Ventilation', '환기'],
  ['BAS', '자동제어'],
  ['Data Center', '데이터센터'],
  ['Energy', '에너지'],
  ['Analysis', '분석'],
  ['Experiment', '실험'],
]
function settings(p: Partial<Climate>) {
  edit({ climate: { ...get().project.climate, ...p } })
}
function frame() {
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 90)
}
function load(i: number) {
  const p = preset(i)
  set({ run: 'ready' })
  edit(
    { training: p.training, objects: p.objects, climate: p.climate, control: p.control, fluid: p.fluid },
    [p.objects[0].id],
  )
  frame()
}
import { useTerm } from '../../i18n/terms'
export function BuildingLibrary() {
  const term = useTerm()
  const t = useT(),
    { project: p } = useEditor(),
    c = p.climate,
    o = useSelected(),
    [unit, U] = useState(1)
  function insert(k: Kind) {
    const link = zoneOrParent(o) || p.objects.find((a) => zone(a) && a.building.floor === c.floor)?.id
    const a = component(k, [0, 0, 0], link, c.floor)
    a.position[1] = (c.floor - 1) * c.height + a.scale[1] / 2
    if (has(ducts, k) && o) a.building.from = o.id
    edit({ objects: [...p.objects, a] }, [a.id])
  }
  return (
    <>
      <Check name={t('Split plan', '평면도 분할')} value={c.split} on={(split) => settings({ split })} />
      {[rooms, walls, air, ducts, cooling, heating, dc, water].map((group, i) => (
        <details key={i}>
          <summary>
            {t(
              [
                'Thermal zones',
                'Architecture',
                'HVAC',
                'Ducts',
                'Cooling',
                'Heating',
                'Data center',
                'Plumbing',
              ][i],
              ['열구역', '건축', '공조', '덕트', '냉방', '난방', '데이터센터', '급배수'][i],
            )}
          </summary>
          {group.map((k) => (
            <button key={k} onClick={() => insert(k)}>
              + {term(k)}
            </button>
          ))}
        </details>
      ))}
      <details>
        <summary>CAD · GLB / GLTF</summary>
        <Choice
          name="Unit"
          value={unit === 1 ? 'm' : 'mm'}
          options={['m', 'mm']}
          on={(v) => U(v === 'm' ? 1 : 0.001)}
        />
        <small>{t('Embedded mesh only · no BIM data', '내장 메시만 지원 · BIM 정보 제외')}</small>
        <input
          style={{ width: '100%' }}
          type="file"
          accept=".glb,.gltf"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (f)
              try {
                const a = await cad(await f.arrayBuffer(), unit)
                a.building.floor = c.floor
                edit({ objects: [...get().project.objects, a] }, [a.id])
                frame()
              } catch (err) {
                alert(String(err))
              }
          }}
        />
      </details>
      <details open>
        <summary>{t('Presets · replace scene', '예제 · 장면 교체')}</summary>
        {presets.map((name, i) => (
          <button key={name} onClick={() => load(i)}>
            {term(name)}
          </button>
        ))}
      </details>
    </>
  )
}
function zoneOrParent(o?: Item) {
  return o?.building && (has(rooms, o.kind) ? o.id : o.building.zone)
}
export function Plan() {
  const { project: p, selection } = useEditor(),
    items = p.objects.filter((x) => x.visible && x.building?.floor === p.climate.floor)
  const size =
    Math.max(
      5,
      ...items.map((o) =>
        Math.max(Math.abs(o.position[0]) + o.scale[0] / 2, Math.abs(o.position[2]) + o.scale[2] / 2),
      ),
    ) + 1
  return (
    <svg
      style={{ height: '39%', background: '#0a1624', borderBottom: '1px solid #23415f' }}
      viewBox={[-size, -size, 2 * size, 2 * size].join(' ')}
      onClick={(e) => {
        const a = items.find((x) => x.id === selection.at(-1)),
          m = e.currentTarget.getScreenCTM()
        if (!a || !m || a.locked || e.target !== e.currentTarget) return
        const v = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()),
          snap = (x: number) => Math.round(x * (p.view.snap ? 2 : 100)) / (p.view.snap ? 2 : 100)
        change(a, { position: [snap(v.x), a.position[1], snap(v.y)] })
      }}
    >
      {items.map((o) => (
        <g
          key={o.id}
          onClick={() => select(o.id)}
          transform={
            'translate(' + o.position[0] + ' ' + o.position[2] + ') rotate(' + -o.rotation[1] + ')'
          }
          style={{ cursor: 'pointer' }}
        >
          <rect
            pointerEvents={zone(o) ? 'stroke' : 'auto'}
            x={-o.scale[0] / 2}
            y={-o.scale[2] / 2}
            width={o.scale[0]}
            height={o.scale[2]}
            fill={o.color}
            fillOpacity={0.28}
            stroke={selection.includes(o.id) ? '#fff' : o.color}
            strokeWidth=".047"
          />
          <title>{o.name}</title>
          <text
            display={selection.includes(o.id) ? 'inline' : 'none'}
            fill="white"
            fontSize=".41"
            textAnchor="middle"
            y={-o.scale[2] / 2 - 0.13}
          >
            {o.name} · {o.scale[0].toFixed(1)}×{o.scale[2].toFixed(1)}m
          </text>
        </g>
      ))}
    </svg>
  )
}
const fmt = (v: number) => Number(v.toFixed(4))
function Data({ row }: { row?: Record<string, number | undefined> }) {
  return (
    <dl>
      {Object.entries(row ?? {}).map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v === undefined ? '—' : fmt(v)}</dd>
        </div>
      ))}
    </dl>
  )
}
const labs = [
  'Wall heat transfer',
  'Building insulation',
  'Air conditioning',
  'Refrigeration cycle',
  'Chiller performance',
  'Cooling tower',
  'Boiler efficiency',
  'Heat exchanger',
  'Psychrometric process',
  'Building ventilation',
  'Data center cooling',
  'Energy optimization',
]
export function BuildingPanel({ tab }: { tab: string }) {
  const t = useT(),
    { project: p } = useEditor(),
    selected = useSelected(),
    c = p.climate,
    zones = p.objects.filter(zone),
    o = selected?.building ? (selected as Element) : zones[0],
    e = active?.building
  live((s) => s.data)
  const row = e?.values.get(o?.id),
    floor = p.objects.filter((x) => x.building?.floor === c.floor)
  const num = (k: keyof Climate, name: string, min = 0, max = 1e6) => (
    <Num
      key={k}
      name={name}
      value={c[k] as number}
      min={min}
      max={max}
      on={(v) => settings({ [k]: v })}
    />
  )
  return (
    <>
      <h3>
        {t('Zone RC · educational', '열구역 RC · 교육용')} · {fmt((e?.time ?? 0) / 3600)} h
      </h3>
      {e?.error && <p role="alert">{e.error}</p>}
      {e?.alarms.map((a, i) => (
        <p style={{ color: '#ff956f' }} key={i}>
          {a}
        </p>
      ))}
      {tab === 'Analysis' ? (
        <Analysis />
      ) : tab === 'Experiment' ? (
        <>
          {labs.map((name, i) => (
            <details key={name}>
              <summary>
                {i + 1} · {name}
              </summary>
              <p>
                {
                  [
                    'U A ΔT',
                    'R = Σ L/k + 0.17',
                    'ṁ cp ΔT',
                    'COP = QL/W',
                    'Q = ṁ cp ΔT',
                    'Range / Approach',
                    'η = Q/E',
                    'ε–NTU',
                    'h = 1.006T + w(2501 + 1.86T)',
                    'ACH = 3600 q/V',
                    'PUE = E/Eit',
                    'E = P Δt',
                  ][i]
                }
              </p>
              <p>
                {t('Change', '변경')}{' '}
                {['k', 'd', 'm³/h', 'h₁', 'kg/s', 'RH', 'η', 'UA', 'RH', 'V', 'IT kW', 'R'][i]} ·{' '}
                {t('Run and compare', '실행 후 비교')}{' '}
                {
                  [
                    'Envelope W',
                    'U',
                    'Indoor °C',
                    'COP',
                    'Capacity',
                    'Range',
                    'Input',
                    'Heat W',
                    'dew',
                    'ACH',
                    'PUE',
                    'kWh',
                  ][i]
                }
              </p>
              <button
                onClick={() => {
                  load([1, 13, 1, 3, 4, 6, 5, 1, 1, 2, 9, 13][i])
                  if (i === 7) {
                    const a = component('Heat Exchanger', [2, 0.5, 0], get().selection[0])
                    edit({ objects: [...get().project.objects, a] }, [a.id])
                  }
                }}
              >
                {t('Reset scene', '장면 초기화')}
              </button>
            </details>
          ))}
          <Data row={row} />
        </>
      ) : (
        <>
          <Choice
            name={t('View', '표시')}
            options={modes}
            value={c.view}
            on={(view) => settings({ view: view as Climate['view'] })}
          />
          <p>
            15°C · 0% · 0 kW{' '}
            <span
              style={{
                display: 'inline-block',
                width: 48,
                height: 8,
                background: 'linear-gradient(90deg,#2574ea,#37de6b,#ec3535)',
              }}
            />{' '}
            40°C · 100% · 100 kW
          </p>
          {tab === 'Building' && (
            <>
              {num('rate', 's / s', 0.001, 3600)}
              {num('height', 'Floor m', 0.1, 100)}
              <Num
                name="Floor"
                value={c.floor}
                step={1}
                min={-10}
                max={200}
                on={(v) => settings({ floor: Math.round(v) })}
              />
              <div className="parts">
                <button
                  onClick={() => {
                    const floor = c.floor + 1,
                      a = component('Office', [0, c.floor * c.height + 1.5, 0], '', floor)
                    edit({ objects: [...p.objects, a], climate: { ...c, floor } }, [a.id])
                    frame()
                  }}
                  disabled={c.floor === 200}
                >
                  + {t('Floor', '층')}
                </button>
                <button
                  disabled={!floor.length || c.floor === 200}
                  onClick={() => {
                    const copy = duplicate(p.objects, c.floor, c.height)
                    edit({ objects: [...p.objects, ...copy], climate: { ...c, floor: c.floor + 1 } }, [
                      copy[0].id,
                    ])
                    frame()
                  }}
                >
                  {t('Duplicate', '복제')}
                </button>
                <button
                  onClick={() => {
                    const visible = !floor.some((a) => a.visible)
                    edit({ objects: p.objects.map((x) => (floor.includes(x) ? { ...x, visible } : x)) })
                  }}
                >
                  {t('Show / hide', '표시 전환')}
                </button>
                <button
                  onClick={() => {
                    set({ selection: floor.map((x) => x.id) })
                    batch('delete')
                  }}
                >
                  {t('Delete floor', '층 삭제')}
                </button>
              </div>
              <p>Σ {fmt(zones.reduce((s, a) => s + dimensions(a).area, 0))} m²</p>
            </>
          )}
          {['Energy', 'Building', 'BAS'].includes(tab) && (
            <details open={tab === 'Energy'}>
              <summary>{t('Weather · example inputs', '기상 · 예시 입력')}</summary>
              {[33, -4, 18].map((outdoor, i) => (
                <button
                  key={i}
                  onClick={() => settings({ outdoor, weather: [], solar: [600, 200, 400][i] })}
                >
                  {t(['Summer', 'Winter', 'Mild'][i], ['여름', '겨울', '환절기'][i])}
                </button>
              ))}
              {num('outdoor', '°C', -50, 60)}
              {num('rh', 'RH %', 0, 100)}
              {num('pressure', 'kPa abs', 70, 110)}
              {num('solar', 'W/m²')}
              {num('wind', 'Wind m/s')}
              {num('direction', 'Wind °', 0, 360)}
              {num('hour', 'h', 0, 24)}
              <Check name="Daily" value={c.daily} on={(daily) => settings({ daily })} />
              <p>CSV · hour,C,RH,W/m2 · {c.weather.length}</p>
              <input
                type="file"
                accept=".csv"
                style={{ width: '100%' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (file)
                    try {
                      settings({ weather: weatherCSV(await file.text()) })
                    } catch {
                      alert('hour,C,RH,W/m2')
                    }
                }}
              />
            </details>
          )}
          {tab === 'Energy' && (
            <>
              {num('price', '₩/kWh')}
              {num('carbon', 'kg CO₂/kWh')}
              <p>{t('Example rates · mean projection', '예시 단가 · 평균 외삽')}</p>
              {e && e.time > 0 && (
                <Data
                  row={{
                    '24h kWh ≈': (e.total * 86400) / e.time,
                    '30d kWh ≈': (e.total * 2592000) / e.time,
                  }}
                />
              )}
              {Array.from(e?.hourly ?? [])
                .slice(-24)
                .map(([h, k]) => (
                  <div key={h}>
                    H{h}　{fmt(k)} kWh
                  </div>
                ))}
            </>
          )}
          {tab === 'Data Center' && (
            <>
              <Choice
                name="Cooling ≈"
                value={c.strategy}
                options={strategies}
                on={(v) => settings({ strategy: v as Climate['strategy'] })}
              />
              <p>{t('Example COP multipliers · no CFD', '예시 COP 배율 · CFD 제외')}</p>
            </>
          )}
          {['Energy', 'Data Center', 'BAS'].includes(tab) && <Data row={e?.summary} />}
          <h3>{t('Zone monitor', '열구역 모니터')}</h3>
          {zones.map((a) => (
            <button key={a.id} onClick={() => select(a.id)}>
              F{a.building.floor} · {a.name}　
              {(e?.states.get(a.id)?.temp ?? a.building.initial).toFixed(2)} °C
            </button>
          ))}
          {tab === 'Cooling' && <Cycle />}
          {tab === 'Plumbing' && (
            <>
              <button onClick={() => load(8)}>{t('Load pressure network', '압력망 예제')}</button>
              <p>
                {t(
                  'Use Fluid for pump and pipe controls. Drainage shows referenced flow only.',
                  '펌프·배관 조작은 유체 모듈에서 합니다. 배수는 연결 유량만 표시합니다.',
                )}
              </p>
            </>
          )}
          {tab === 'BAS' && (
            <p>
              {t(
                'Use Electrical → PLC / Automation for AI0 and Q0.0.',
                '전기 → PLC / 자동화에서 AI0·Q0.0을 설정합니다.',
              )}
            </p>
          )}
          {tab === 'Ventilation' && <Chart />}
          {o && <Inspector key={o.id} o={o} tab={tab} />}
          <Data row={row} />
        </>
      )}
    </>
  )
}
function Inspector({ o, tab }: { o: Element; tab: string }) {
  const { project: p } = useEditor(),
    b = o.building,
    t = useT(),
    c = p.climate,
    isRoom = has(rooms, o.kind)
  const patch = (v: Partial<Unit>) => change(o, { building: { ...b, ...v } })
  const num = (k: keyof Unit, name: string, min = 0, max = 1e6) => (
    <Num key={k} name={name} value={b[k] as number} min={min} max={max} on={(v) => patch({ [k]: v })} />
  )
  const link = (k: 'zone' | 'adjacent' | 'from' | 'pipe', list: Item[]) => (
    <label className="spread">
      {k}
      <select value={b[k]} onChange={(e) => patch({ [k]: e.target.value })}>
        <option value="">—</option>
        {list
          .filter((a) => a !== o)
          .map((a) => (
            <option key={a.id} value={a.id}>
              F{a.building?.floor} {a.name} {a.id.slice(0, 4)}
            </option>
          ))}
      </select>
    </label>
  )
  const { area, volume } = dimensions(o)
  return (
    <>
      <h3>
        {o.name} · {o.id.slice(0, 4)}
      </h3>
      {tab === 'Architecture' && (
        <>
          <Vector name="XYZ m" value={o.position} on={(position) => change(o, { position })} />
          <Vector name="W H D · m" value={o.scale} min={0.01} on={(scale) => change(o, { scale })} />
          <Num
            name="Floor"
            step={1}
            value={b.floor}
            min={-10}
            max={200}
            on={(v) => patch({ floor: Math.round(v) })}
          />
        </>
      )}
      {isRoom ? (
        <>
          <p>
            {fmt(area)} m² · {fmt(volume)} m³
          </p>
          {num('initial', 'Initial °C', -50, 60)}
          {num('rh', 'Initial RH %', 0, 100)}
          {num('setpoint', 'Target °C', -50, 60)}
          {num('targetRH', 'Target RH %', 0, 100)}
          {num('people', 'People')}
          {num('lights', 'Lights W')}
          {num('gain', 'Equipment W')}
          {num('glazing', 'Solar m²')}
          {num('mass', 'J/m²K', 0.001)}
          {num('vent', 'Outdoor m³/h')}
          {num('infiltration', 'Infiltration /h')}
          {num('recovery', 'HRV %', 0, 100)}
          {link('adjacent', p.objects.filter(zone))}
          {num('coupling', 'W/K')}
          {tab === 'Architecture' && (
            <>
              <button
                onClick={() => {
                  const [w, h, d] = o.scale,
                    [x, y, z] = o.position
                  const half = {
                    ...o,
                    scale: [w / 2, h, d] as Item['scale'],
                    building: {
                      ...b,
                      people: b.people / 2,
                      lights: b.lights / 2,
                      gain: b.gain / 2,
                      glazing: b.glazing / 2,
                      vent: b.vent / 2,
                    },
                  }
                  const second = {
                    ...half,
                    id: id(),
                    name: o.name.slice(0, 77) + ' B',
                    position: [x + w / 4, y, z] as Item['position'],
                  }
                  edit({
                    objects: [
                      ...p.objects.map((a) =>
                        a === o
                          ? {
                              ...half,
                              building: { ...half.building, adjacent: second.id },
                              position: [x - w / 4, y, z] as Item['position'],
                            }
                          : a,
                      ),
                      second,
                    ],
                  })
                }}
              >
                {t('Split X', 'X 분할')}
              </button>
              <button
                disabled={!b.adjacent}
                onClick={() => {
                  const a = p.objects.filter(zone).find((x) => x.id === b.adjacent)
                  if (!a) return
                  const [w, h, d] = o.scale,
                    [x, y, z] = o.position
                  if (
                    y !== a.position[1] ||
                    z !== a.position[2] ||
                    h !== a.scale[1] ||
                    d !== a.scale[2] ||
                    Math.abs(Math.abs(x - a.position[0]) - (w + a.scale[0]) / 2) > 0.001
                  )
                    return alert('X alignment')
                  const v = a.building
                  edit({
                    objects: p.objects
                      .filter((i) => i !== a)
                      .map((i) =>
                        i === o
                          ? {
                              ...o,
                              scale: [w + a.scale[0], h, d],
                              position: [(x * w + a.position[0] * a.scale[0]) / (w + a.scale[0]), y, z],
                              building: {
                                ...b,
                                adjacent: '',
                                people: b.people + v.people,
                                lights: b.lights + v.lights,
                                gain: b.gain + v.gain,
                                glazing: b.glazing + v.glazing,
                                vent: b.vent + v.vent,
                              },
                            }
                          : i.building?.zone === a.id
                            ? { ...i, building: { ...i.building, zone: o.id } }
                            : i,
                      ),
                  })
                }}
              >
                {t('Merge adjacent', '인접 병합')}
              </button>
            </>
          )}
        </>
      ) : (
        link('zone', p.objects.filter(zone))
      )}
      {isRoom || has(walls, o.kind) ? (
        <details open={tab === 'Architecture'}>
          <summary>
            U {fmt(uValue(b.layers))} W/m²K · {t('Example', '예시')}
          </summary>
          {b.layers.map((l, i) => {
            const update = (v: Partial<typeof l>) =>
              patch({ layers: b.layers.map((x, j) => (i === j ? { ...x, ...v } : x)) })
            return (
              <details key={i}>
                <summary>
                  {l.name} · R {fmt(l.d / l.k)}
                </summary>
                <Choice
                  name="Material"
                  options={materials}
                  value={l.name}
                  on={(name) =>
                    update(
                      layer(
                        materials.findIndex((x) => x === name),
                        l.d,
                      ),
                    )
                  }
                />
                {(['d', 'k', 'density', 'cp', 'alpha', 'epsilon'] as const).map((k, h) => (
                  <Num
                    key={k}
                    name={['m', 'W/mK', 'kg/m³', 'J/kgK', 'α', 'ε'][h]}
                    value={l[k]}
                    min={h < 4 ? 0.0001 : 0}
                    max={h < 4 ? 1e6 : 1}
                    on={(v) => update({ [k]: v })}
                  />
                ))}
                <button
                  disabled={b.layers.length === 1}
                  onClick={() => patch({ layers: b.layers.filter((_, j) => i !== j) })}
                >
                  −
                </button>
              </details>
            )
          })}
          <button
            disabled={b.layers.length >= 32}
            onClick={() => patch({ layers: [...b.layers, layer(7, 0.05)] })}
          >
            + R
          </button>
          <p>εσAΔT⁴ · {fmt(radiation(b.layers[0].epsilon, 1, c.outdoor, b.initial))} W/m²</p>
        </details>
      ) : (
        <>
          <Choice
            name="Mode"
            options={building.shape.mode.removeDefault().options}
            value={b.mode}
            on={(mode) => patch({ mode: mode as Unit['mode'] })}
          />
          <Choice
            name="Fault"
            options={building.shape.fault.removeDefault().options}
            value={b.fault}
            on={(fault) => patch({ fault: fault as Unit['fault'] })}
          />
          {num('power', 'kW')}
          {num('cop', 'COP', 0.001)}
          {num('eff', 'η', 0.001, 1)}
          {num('flow', 'm³/h')}
          {num('fan', 'Fan %', 0, 100)}
          {num('fresh', 'OA %', 0, 100)}
          {num('supply', 'Supply °C', -50, 60)}
          {num('filter', 'Filter Pa')}
          <Check name="RH control" value={b.humidity} on={(humidity) => patch({ humidity })} />
          {link(
            'from',
            p.objects.filter((a) => a.building && a.building.zone === b.zone),
          )}
          {link(
            'pipe',
            p.objects.filter((a) => a.line),
          )}
          {num('water', 'kg/s')}
          {num('inlet', 'In °C', -50, 60)}
          {num('outlet', 'Out / cold °C', -50, 60)}
          {num('source', 'Source °C', -50, 60)}
          {num('ua', 'UA W/K', 0.001)}
          {num('coldFlow', 'Cold kg/s', 0.001)}
          <Check name="Parallel" value={b.parallel} on={(parallel) => patch({ parallel })} />
          <Check name="Schedule" value={b.schedule} on={(schedule) => patch({ schedule })} />
          {num('start', 'Start h', 0, 24)}
          {num('end', 'End h', 0, 24)}
        </>
      )}
    </>
  )
}
function Cycle() {
  const c = useEditor((s) => s.project.climate),
    t = useT(),
    [m, a, b, d] = c.cycle
  return (
    <details open>
      <summary>{t('Concept cycle', '개념 냉동 사이클')}</summary>
      <p>
        1 → 2 {t('Compression', '압축')} · 2 → 3 {t('Condensation', '응축')} · 3 → 4{' '}
        {t('Expansion', '팽창')} · 4 → 1 {t('Evaporation', '증발')}
      </p>
      <svg viewBox="0 0 240 110">
        <path d="M175 85L210 22H32V85Z" fill="none" stroke="#56dcda" strokeWidth="2" />
        {['1 Gas', '2 Gas', '3 Liquid', '4 Mix'].map((v, i) => (
          <text
            key={v}
            x={[162, 186, 10, 10][i]}
            y={i === 0 || i === 3 ? 103 : 15}
            fill="white"
            fontSize="12"
          >
            {v}
          </text>
        ))}
      </svg>
      <p>h₃ = h₄ · {t('Example kJ/kg · no fluid properties', '예시 kJ/kg · 냉매 물성 제외')}</p>
      {c.cycle.map((v, i) => (
        <Num
          key={i}
          name={['kg/s', 'h1', 'h2', 'h3'][i]}
          value={v}
          min={0.001}
          on={(x) =>
            settings({ cycle: climate.shape.cycle.parse(c.cycle.map((y, j) => (i === j ? x : y))) })
          }
        />
      ))}
      {b > a && a > d ? (
        <>
          <p>kW · US RT</p>
          <Data row={cycle(m, a, b, d)} />
        </>
      ) : (
        <p>h₂ &gt; h₁ &gt; h₃</p>
      )}
    </details>
  )
}
function Chart() {
  const c = useEditor((s) => s.project.climate),
    o = useSelected(),
    p = c.pressure,
    [t, T] = useState(25),
    [rh, H] = useState(50),
    v = psychro(t, rh, p),
    row = active?.building.values.get(o?.id ?? '')
  const coords = (x: number, y: number) => [
    (x + 10) * 4,
    165 - (160 * humidity(x, y, p)) / humidity(50, 100, p),
  ]
  return (
    <>
      <h3>Psychrometrics · °C / kg/kg</h3>
      <Num name="°C" min={-10} max={50} value={t} on={T} />
      <Num name="RH %" min={0} max={100} value={rh} on={H} />
      <svg viewBox="0 0 250 185" style={{ background: '#0a1726' }}>
        {[20, 40, 60, 80, 100].map((a) => (
          <polyline
            key={a}
            points={Array.from({ length: 61 }, (_, i) => coords(i - 10, a).join()).join(' ')}
            stroke="#387995"
            fill="none"
          />
        ))}
        <circle cx={coords(t, rh)[0]} cy={coords(t, rh)[1]} r="4" fill="orange" />
        {row?.['Mixed °C'] !== undefined && (
          <polyline
            stroke="#53edbe"
            fill="none"
            points={[
              coords(c.outdoor, c.rh),
              coords(row['Mixed °C'], row['Mixed RH %']),
              coords(row['Supply °C'], relativeRH(row, p)),
            ]
              .map((x) => x.join())
              .join(' ')}
          />
        )}
        <text y="179" x="5" fill="white" fontSize="10">
          −10　　 0　　 10　　 20　　 30　　 40　　 50 °C
        </text>
      </svg>
      <Data row={v} />
      <small>ASHRAE 2017 ch.1 · −50 … 60 °C · wet ≈ h const · h kJ/kg · m³/kg</small>
    </>
  )
}
function relativeRH(row: Record<string, number>, p: number) {
  return Math.min(
    100,
    (row['Mixed RH %'] * humidity(row['Mixed °C'], 1, p)) / humidity(row['Supply °C'], 1, p),
  )
}
