import { useTerm } from '../../i18n/terms'
const examplesKo =
  '기본 비행역학|고정익 공기역학|전기 추진|다중 로터 정지비행|양력·순항 분리형 eVTOL|틸트로터 전환|항공기 배터리|지역 에어택시|도심 버티포트 운영|농촌 버티포트망|UAM 관제|항공기 충전소|해안 관광|도서 지역 교통|고흥 미래 모빌리티 가상망|UAM 사업 분석|로보택시 환승|미래 교통 통합망'.split(
    '|',
  )
import { useState } from 'react'
import { Choice } from '../../components/Fields'
import { cad } from '../building/import'
import { edit, set, useEditor, useT, get } from '../../stores/editor'
import { change, select, useSelected, download } from '../../core/project/actions'
import { active, live } from '../../core/simulation/Runtime'
import { Analysis } from '../../components/Analysis'
import { params } from '../../components/Parameters'
import { Data, Link } from '../transportation/Panel'

import {
  air,
  aircraft,
  types,
  parts,
  sites,
  zones,
  port,
  zone,
  sky,
  market,
  type Plane,
} from './catalog'
import { assign, initial } from './engine'
import { create, example, names } from './design'
import { estimate, business, polar } from './physics'
import type { Item } from '../../core/project/model'
export const aviationTabs =
  'Aircraft Aerodynamics Propulsion Flight eVTOL Battery Airspace Vertiport UAM Fleet Business Analysis Experiment'
    .split(' ')
    .map((x, i) => [
      x,
      '항공기 공기역학 추진 비행 수직이착륙 배터리 공역 버티포트 운항 관제 사업 분석 실험'.split(' ')[i],
    ])
function load(i: number) {
  const { objects, world, control, training, factory, fluid, mobility, climate, sky } = example(i)
  set({ run: 'ready' })
  edit({ objects, world, control, training, factory, fluid, mobility, climate, sky }, [objects[0].id])
}
export function AviationLibrary() {
  const [units, U] = useState('m')
  const term = useTerm()
  const { project: p } = useEditor(),
    o = useSelected(),
    t = useT()
  return (
    <>
      {[types, parts, sites, zones].map((group, i) => (
        <details key={i}>
          <summary>
            {t(
              ['Aircraft', 'Components', 'Vertiports', 'Airspace'][i],
              ['항공기', '부품', '버티포트', '공역'][i],
            )}
          </summary>
          {group.map((k) => (
            <button
              key={k}
              onClick={() => {
                const m = create(
                  k,
                  [0, i === 0 && types.slice(0, 6).some((x) => x === k) ? 25 : 0, 0],
                  {},
                  i === 1 && o?.air?.plane ? o.id : '',
                )
                edit({ objects: [...p.objects, m] }, [m.id])
              }}
            >
              + {term(k)}
            </button>
          ))}
        </details>
      ))}
      <details>
        <summary>CAD · GLB / GLTF</summary>
        <Choice name="Unit" value={units} options={['m', 'mm']} on={U} />
        <small>
          {t(
            'Embedded mesh · attach to selected aircraft · set mass separately',
            '내장 메시 · 선택한 항공기에 연결 · 질량 별도 입력',
          )}
        </small>
        <input
          type="file"
          style={{ width: '100%' }}
          accept=".glb,.gltf"
          onChange={async (ev) => {
            const file = ev.target.files?.[0]
            if (!file) return
            try {
              const obj = await cad(await file.arrayBuffer(), units === 'm' ? 1 : 0.001)
              obj.name = file.name.slice(0, 80)
              obj.air = air.parse({ parent: o?.air?.plane ? o.id : '' })
              if (get().project.id === p.id) edit({ objects: [...get().project.objects, obj] }, [obj.id])
            } catch (err) {
              alert(String(err))
            }
          }}
        />
      </details>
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
export function AviationMap() {
  const { project: p } = useEditor()
  live((s) => s.data)
  const a = p.objects.filter((o) => o.air?.plane || o.air?.port || o.air?.zone),
    x = a.map((o) => o.position[0]),
    z = a.map((o) => o.position[2]),
    l = Math.min(...x, 0),
    b = Math.min(...z, 0),
    w = Math.max(...x, 50) - l,
    h = Math.max(...z, 25) - b,
    u = Math.max(w / 170, h / 50, 1)
  return (
    <svg
      style={{ background: '#091622', height: '31%' }}
      viewBox={[l - u * 12, b - u * 12, w + u * 24, h + u * 24].join(' ')}
    >
      {a.map((o) => {
        const c = o.air!.plane,
          r = active?.aviation.states.get(o.id),
          [X, , Z] = r?.pos.toArray() ?? o.position
        return (
          <g key={o.id} onClick={() => select(o.id)}>
            {c && (
              <polyline
                points={[o, ...[c.via, c.destination].flatMap((k) => a.filter((x) => x.id === k))]
                  .map((v) => v.position[0] + ',' + v.position[2])
                  .join(' ')}
                stroke="#489abb"
                fill="none"
                strokeWidth={u * 0.45}
              />
            )}
            <circle
              cx={X}
              cy={Z}
              r={o.air!.zone ? o.air!.zone.radiusM : c ? 2 * u : 4 * u}
              fill={o.kind === 'Restricted Zone' || r?.fault ? '#eb6965' : c ? '#ffca65' : '#2eddcb'}
              opacity={o.air!.zone ? 0.25 : 1}
            />
            <text x={X} y={Z + (c ? -4 : 8) * u} textAnchor="middle" fill="white" fontSize={3.3 * u}>
              {c ? (r?.phase ?? 'Parked') : o.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
function Foil({ c }: { c: Plane }) {
  const xx = Array.from({ length: 51 }, (_, i) => i / 50),
    points = (k: number) =>
      xx
        .map((x) =>
          [
            25 + x * 200,
            65 - 200 * (c.camber * 4 * x * (1 - x) + k * c.thickness * Math.sqrt(x) * (1 - x) * 1.3),
          ].join(','),
        )
        .join(' ')
  return (
    <svg viewBox="0 0 250 205" width="100%" style={{ background: '#102234' }}>
      {[-2, -1, 1, 2].map((y) => (
        <path
          key={y}
          d={'M0 ' + (65 + y * 18) + ' Q90 ' + (65 + y * 34) + ' 250 ' + (65 + y * 18)}
          stroke="#487d99"
          fill="none"
        />
      ))}
      <text x="111" y="18" fontSize="12" fill="#7de9c3">
        {polar(c).cl >= 0 ? '↑ L' : '↓ L'}
      </text>
      <text x="197" y="47" fontSize="12" fill="#ffbd61">
        D →
      </text>
      <g transform={'rotate(' + c.alpha + ' 125 65)'}>
        <path d="M25 65 H225" strokeDasharray="3 3" stroke="#829fb2" />
        {[-1, 0, 1].map((k) => (
          <polyline key={k} points={points(k)} stroke={k ? '#48dbd4' : '#ffbd61'} fill="none" />
        ))}
      </g>
      {['CL', 'CD', 'L/D ÷ 10'].map((k, j) => (
        <g key={k}>
          <polyline
            points={xx
              .map((x) => {
                const { cl, cd } = polar(c, x * 60 - 30)
                return [25 + 200 * x, 160 - 30 * [cl, cd, cl / cd / 10][j]].join(',')
              })
              .join(' ')}
            stroke={['cyan', 'orange', 'white'][j]}
            fill="none"
          />
          <text x={30 + 70 * j} y={201} fontSize={11} fill={['cyan', 'orange', 'white'][j]}>
            {k}
          </text>
        </g>
      ))}
    </svg>
  )
}
const labs = [
  'Lift · L = qSCL',
  'Drag · D = qSCD',
  'Stall · α → CL',
  'Rotor · P ∝ T^1.5 / √A',
  'Hover · T = mg',
  'Transition · Lift + Ty',
  'Pack · Wh ÷ Wh/kg',
  'Range · V × t',
  'Payload · Σ kg',
  'Slots · pads × time',
  'Charging · kWh / kW',
  'Traffic · flights / h',
  'Region · km / kmh',
  'Business · fares − costs',
  'Transfers · Σ time',
]
export function AviationPanel({ tab }: { tab: string }) {
  const translate = useTerm()
  const { project: p } = useEditor(),
    t = useT(),
    data = live((s) => s.data),
    w = p.sky,
    e = active?.aviation,
    planes = p.objects.filter((x) => x.air?.plane),
    ports = p.objects.filter((x) => x.air?.port),
    o = useSelected() ?? planes[0],
    a = o?.air,
    c = a?.plane,
    s = e?.states.get(o?.id),
    config = params(sky, w, (x) => edit({ sky: { ...w, ...x } }))
  const patch = (x: Partial<Plane>) => change(o, { air: { ...a!, plane: { ...c!, ...x } } }),
    f = c ? params(aircraft, c, patch) : undefined
  const preview = c ? (s ?? initial(o, c, p)) : undefined
  function pick(list: Item[]) {
    return list.map((x) => (
      <button key={x.id} onClick={() => select(x.id)}>
        {x.name} · {x.id.slice(0, 4)} {e?.states.get(x.id)?.phase}
      </button>
    ))
  }
  const plan = c
    ? estimate(
        c,
        w,
        p.objects.filter((x) => x.air?.parent === o.id).reduce((n, x) => n + x.air!.kg, 0),
      )
    : undefined
  return (
    <>
      <small>
        {t(
          'Virtual · educational · fictional sites & KRW · isolated rotor disks',
          '교육용 가상 지역·단가 · 로터 간섭 제외',
        )}
      </small>
      {tab === 'Analysis' ? (
        <>
          <button
            onClick={() => download('aviation.json', JSON.stringify({ samples: data, log: s?.log }))}
          >
            JSON
          </button>
          <Analysis />
        </>
      ) : tab === 'Experiment' ? (
        <>
          <p>
            {t(
              'Open a scene and Run. Change one variable after Stop, then compare Analysis traces.',
              '예제를 실행하세요. 정지 후 변수 하나를 변경하고 분석 그래프를 비교하세요.',
            )}
          </p>
          {labs.map((l, i) => (
            <button key={l} onClick={() => load([1, 1, 1, 3, 3, 5, 6, 7, 4, 8, 11, 10, 14, 15, 16][i])}>
              {l}
              <br />
              <small>
                {
                  [
                    'area → lift',
                    'CD → drag',
                    'α → CL',
                    'diameter → hover kW',
                    'mass → TWR',
                    'speed → rotor N',
                    'Wh/kg → mass',
                    'speed → range',
                    'people → kWh',
                    'pads → wait',
                    'charger kW → time',
                    'depart → queue',
                    'access → total min',
                    'fare → annual net',
                    'taxi → total time',
                  ][i]
                }
              </small>
            </button>
          ))}
        </>
      ) : (
        <>
          {config('mode camera split')}
          {s && (
            <>
              <h3>
                {translate(s.fault || s.phase)} {s.close ? '⚠ Separation' : ''}
              </h3>
              <Data
                row={{
                  'Altitude m': s.pos.y,
                  'Ground m/s': s.v,
                  'SOC %': (100 * s.energy) / s.plan.usable,
                  'Power kW': s.power,
                }}
              />
            </>
          )}
          {tab === 'Vertiport' && (
            <>
              {pick(ports)}
              {a?.port &&
                params(port, a.port, (x) => change(o, { air: { ...a, port: { ...a.port!, ...x } } }))()}
            </>
          )}
          {tab === 'Airspace' && (
            <>
              {config(
                'weather density windMS windDeg gustMS visibilityM temperatureC pressurePa separationM',
              )}
              {pick(p.objects.filter((x) => x.air?.zone))}
              {a?.zone &&
                params(zone, a.zone, (x) => change(o, { air: { ...a, zone: { ...a.zone!, ...x } } }))()}
            </>
          )}
          {tab === 'Aircraft' && a && !c && (
            <>
              <Link
                name="Parent"
                items={planes}
                value={a.parent}
                on={(parent) => change(o, { air: { ...a, parent } })}
              />
              {params(air, a, (x) => change(o, { air: { ...a, ...x } }))('kg')}
            </>
          )}
          {pick(planes)}
          {c && f && plan && (
            <>
              {tab === 'Aircraft' && (
                <>
                  {f(
                    'architecture emptyKg maxKg payloadKg seats people personKg cargoKg spanM areaM2 inside explode',
                  )}
                  <Data
                    row={{
                      'Mass kg': plan.mass,
                      'Payload kg': plan.payload,
                      'Pack kg': plan.battery,
                      'CG x': preview?.cg.x,
                      'CG y': preview?.cg.y,
                      'CG z': preview?.cg.z,
                    }}
                  />
                  {pick(p.objects.filter((x) => x.air?.parent === o.id))}
                </>
              )}
              {tab === 'Aerodynamics' && (
                <>
                  <Foil c={c} />
                  <small>α −30° … 30° · conceptual flow</small>
                  {f('alpha cd areaM2 cruiseMS camber thickness flap spoiler')}
                  <Data row={plan} />
                </>
              )}
              {['eVTOL', 'Propulsion'].includes(tab) && (
                <>
                  {f(
                    'architecture rotors diameterM rpm reverse motorKW efficiency cruiseMS limitMS auxKW',
                  )}
                  <Data row={plan} />
                </>
              )}
              {tab === 'Flight' && (
                <>
                  {f(
                    'mode heightM heading throttle climbMS elevator aileron rudder flap spoiler sensorS bias',
                  )}
                  <button onClick={() => patch({ mode: 'Land' })}>{t('Land', '착륙')}</button>
                  {s && (
                    <svg viewBox="0 0 240 96" width="100%" style={{ background: '#0c1c2a' }}>
                      <g transform={'rotate(' + -s.roll + ' 120 48)'}>
                        <rect x="73" y="7" width="94" height="82" fill="#357493" />
                        <rect x="73" y={48 + s.pitch} width="94" height={41 - s.pitch} fill="#735841" />
                        <path d={'M73 ' + (48 + s.pitch) + ' h94'} stroke="white" />
                      </g>
                      <path
                        d="M85 48 h25 l10 6 10 -6 h25"
                        fill="none"
                        stroke="#ffcd72"
                        strokeWidth={2}
                      />
                      <text x="3" y="49" fill="white" fontSize="11">
                        {s.v.toFixed(1)} m/s
                      </text>
                      <text x="181" y="49" fill="white" fontSize="11">
                        {s.pos.y.toFixed(1)} m
                      </text>
                    </svg>
                  )}
                  <Data row={s?.metrics ?? {}} />
                  <Data row={s?.sensor ?? {}} />
                </>
              )}
              {tab === 'Battery' && (
                <>
                  {f(
                    'packKWh packWhKg voltage soc health reserve dischargeKW chargeKW chargeEfficiency tempC',
                  )}
                  <Data row={plan} />
                  {[0.5, 1, 1.5].map((k) => (
                    <Data
                      key={k}
                      row={{
                        'Pack kWh': k * c.packKWh,
                        'Range km ≈': estimate({ ...c, packKWh: k * c.packKWh }, w).range,
                      }}
                    />
                  ))}
                </>
              )}
              {tab === 'UAM' && (
                <>
                  {f('mode departS people cargoKg fare heightM cruiseMS')}
                  <label>
                    Passenger ID
                    <input value={c.passenger} onChange={(x) => patch({ passenger: x.target.value })} />
                  </label>
                  <button
                    onClick={() => {
                      const next = assign(p, c)
                      if (next) {
                        edit({ objects: p.objects.map((x) => (x.id === next.id ? next : x)) }, [next.id])
                      } else
                        alert(
                          t(
                            'Use a unique passenger ID and a free Hover aircraft at origin',
                            '고유 승객 ID와 출발지의 대기 기체가 필요합니다',
                          ),
                        )
                    }}
                  >
                    {t('Assign to available aircraft', '가용 기체 자동 배정')}
                  </button>
                  <p>{preview?.fault}</p>
                  {(['origin', 'via', 'destination'] as const).map((k) => (
                    <Link
                      key={k}
                      name={k}
                      items={k === 'via' ? p.objects.filter((x) => x.air?.zone) : ports}
                      value={c[k]}
                      on={(v) => patch({ [k]: v })}
                    />
                  ))}
                  {config('groundKm groundKmh accessMin')}
                  <Data
                    row={{
                      'Ground min': (60 * w.groundKm) / w.groundKmh,
                      'Air + access min ≈': preview
                        ? preview.plan.seconds / 60 + w.accessMin
                        : undefined,
                      'Need kWh ≈': preview?.plan.need,
                      'Available kWh': plan.available,
                    }}
                  />
                </>
              )}
              {tab === 'Fleet' && (
                <>
                  {f('maintenance hours inspectH')}
                  <Data
                    row={{
                      'Flight h':
                        c.hours + Object.values(s?.log ?? {}).reduce((n, x) => n + x.s / 3600, 0),
                      Cycles: Number(!!s?.done),
                    }}
                  />
                </>
              )}
              {tab === 'Business' && (
                <>
                  <small>KRW · cash before taxes, no depreciation</small>
                  {f('seats fare')}
                  {params(market, w.market, (x) =>
                    edit({ sky: { ...w, market: { ...w.market, ...x } } }),
                  )()}
                  <Data row={business(w.market, c)} />
                  {[1, 3, 5, 10].map((n) => (
                    <Data
                      key={n}
                      row={{
                        fleet: n,
                        ...Object.fromEntries(
                          [0.8, 1, 1.2].map((k) => [
                            'Net ×' + k,
                            business(w.market, c, n, k)['Annual net'],
                          ]),
                        ),
                      }}
                    />
                  ))}
                </>
              )}
              {s &&
                Object.entries(s.log).map(([k, x]) => (
                  <details key={k}>
                    <summary>
                      {k} · {x.kWh.toFixed(3)} kWh
                    </summary>
                    <Data row={{ ...x, 'Mean kW': (x.kWh * 3600) / x.s }} />
                  </details>
                ))}
            </>
          )}
          <Data row={e?.sample(o?.id) ?? {}} />
        </>
      )}
    </>
  )
}
