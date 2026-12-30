import { useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'
import { useEditor, useT, edit, set, get, save } from '../../stores/editor'
import { change, useSelected, select } from '../../core/project/actions'
import { id, blank, type Item } from '../../core/project/model'
import { Num, Check } from '../../components/Fields'
import { Analysis } from '../../components/Analysis'
import { active, live } from '../../core/simulation/Runtime'
import {
  has,
  supplies,
  passive,
  switches,
  protection,
  logic,
  loads,
  meters,
  panels,
  relays,
  pending,
  sources,
  waveforms,
  motorTypes,
  type Kind,
} from './catalog'
import { component, pins, type Component } from './circuit'
import { device, exercise, labs, presets, theory, lesson } from './examples'
import { Bindings, Scan, PID, Pick, HMISettings } from './Control'
import { calculate, waveform, synchronous } from './calculations'
import { useWord, update } from './ui'
import './electrical.css'
export function loadExercise(i: number) {
  const { project, past, saved, ko } = get()
  if (
    project !== saved &&
    (saved || past.length) &&
    !confirm(ko ? '저장하지 않은 작업을 닫을까요?' : 'Close unsaved work?')
  )
    return
  const { objects, selected, control, fluid } = exercise(i)
  const p = { ...blank([...labs, ...presets][i][0]), objects, control, fluid }
  set({ project: p, selection: [selected.id], run: 'ready', saved: undefined, past: [], future: [] })
  active?.reset()
  setTimeout(() => document.querySelector<HTMLButtonElement>('[title="Frame (Home)"]')?.click(), 30)
}
export function ElectricalLibrary({ tab }: { tab: string }) {
  const { ko, project } = useEditor(),
    t = useT(),
    w = useWord()
  function add(k: Kind) {
    const n = project.objects.filter(component).length,
      o = device(k, 80 + (n % 4) * 160, 70 + Math.floor(n / 4) * 110)
    o.name = k + ' ' + (n + 1)
    edit({ objects: [...project.objects, o] }, [o.id])
  }
  return (
    <>
      <details open>
        <summary>{t('Experiments', '실험')}</summary>
        {labs.map((x, i) => (
          <button key={i} onClick={() => loadExercise(i)}>
            {String(i + 1).padStart(2, '0')}　{x[+ko]}
          </button>
        ))}
      </details>
      <details open={tab === 'Experiment'}>
        <summary>{t('Automation presets', '자동화 예제')}</summary>
        {presets.map((x, i) => (
          <button key={i} onClick={() => loadExercise(i + 12)}>
            {x[+ko]}
          </button>
        ))}
      </details>
      {[supplies, passive, switches, protection, logic, loads, meters, panels].map((list, i) => (
        <details key={i} open={i === 0 && tab === 'Power'}>
          <summary>
            {t(
              ['Power', 'Passive', 'Switching', 'Protection', 'Control', 'Load', 'Meters', 'Cabinet'][i],
              ['전원', '수동 소자', '스위치', '보호', '제어', '부하', '계측', '제어반'][i],
            )}
          </summary>
          <div className="parts">
            {list.map((k) => (
              <button key={k} onClick={() => add(k)}>
                {w(k)}
                {has(pending, k) ? ' · ' + t('Pending', '준비 중') : ''}
              </button>
            ))}
          </div>
        </details>
      ))}
    </>
  )
}
export function Safety() {
  const c = useEditor((s) => s.project.control),
    t = useT()
  live((s) => s.data)
  const a = active?.electrical
  return (
    <>
      <button
        style={{ background: c.emergency || a?.stopLatch ? '#b03246' : '#562036', color: 'white' }}
        onClick={() => {
          if (a) a.stopLatch = true
          update({ emergency: !c.emergency })
        }}
      >
        {c.emergency ? t('Release', '해제') : t('E-stop', '비상정지')}
      </button>
      <button
        disabled={c.emergency}
        onClick={() => {
          a?.reset()
          if (get().run === 'paused') active?.single()
        }}
      >
        {t('PLC reset', 'PLC 초기화')}
      </button>
    </>
  )
}
function Calculator() {
  const t = useT(),
    [v, V] = useState([12, 6, 10, 2, 7200, 0.85, 60, 4, 1740, 20]),
    [unit, U] = useState([1, 1, 1])
  const [volts, r, b, i, s, pf, hz, poles, rpm, out] = v
  const results = calculate(
    volts * unit[0],
    r * unit[1],
    b * unit[1],
    i * unit[2],
    s,
    pf,
    hz,
    poles,
    rpm,
    out,
  )
  return (
    <details>
      <summary>{t('Calculator', '전기 계산기')}</summary>
      {[
        ['V', 'mV'],
        ['Ω', 'kΩ', 'MΩ'],
        ['A', 'mA'],
      ].map((keys, j) => (
        <select key={j} onChange={(e) => U(unit.map((x, k) => (k === j ? +e.target.value : x)))}>
          {keys.map((x, k) => (
            <option key={k} value={k ? (j === 1 ? 1000 ** k : 0.001) : 1}>
              {x}
            </option>
          ))}
        </select>
      ))}
      {['V RMS', 'R1', 'R2', 'I RMS', 't s', 'cos φ', 'Hz', 'Poles', 'RPM', 'Output W'].map((k, j) => (
        <Num
          key={k}
          name={k}
          value={v[j]}
          min={0.0001}
          max={j === 5 ? 1 : 1e6}
          on={(n) => V(v.map((x, i) => (i === j ? n : x)))}
        />
      ))}
      {Object.entries(results).map(([k, n]) => (
        <p key={k}>
          {k}　{+n.toPrecision(6)}
        </p>
      ))}
    </details>
  )
}
function Scope({ o }: { o: Component }) {
  const { project } = useEditor(),
    t = useT(),
    a = active?.electrical,
    r = a?.result?.readings.get(o.id)
  const src = project.objects.filter(component).find((x) => has(sources, x.kind))
  if (!src || !r) return <p>{t('Run a connected circuit.', '연결한 회로를 실행하세요.')}</p>
  const e = src.electric,
    v = Math.abs(r.v),
    i = Math.abs(r.i),
    phase = e.phase,
    times = o.electric.timeScale
  const data = Array.from({ length: 241 }, (_, j) => {
    const time = (j * times) / 240
    return {
      ms: +(time * 1000).toFixed(3),
      V: waveform(e.wave, v, e.hz, phase, time) / o.electric.scale,
      A: waveform(e.wave, i, e.hz, phase, time),
      B: waveform(e.wave, v, e.hz, phase - 120, time) / o.electric.scale,
      C: waveform(e.wave, v, e.hz, phase + 120, time) / o.electric.scale,
    }
  })
  return (
    <>
      <p>
        {e.wave === 'DC' ? 'DC' : e.hz + ' Hz'} · {v.toFixed(3)} V RMS ·{' '}
        {(v * (e.wave === 'Sine' ? Math.SQRT2 : e.wave === 'Triangle' ? Math.sqrt(3) : 1)).toFixed(2)} V
        peak · {phase}°
      </p>
      <LineChart width={245} height={145} data={data}>
        <XAxis dataKey="ms" hide />
        <YAxis width={38} />
        <Tooltip contentStyle={{ background: '#102030' }} />
        {['V', 'A', ...(e.phases === '3' ? ['B', 'C'] : [])].map((k, i) => (
          <Line
            key={k}
            dataKey={k}
            stroke={['#44c7ff', '#f0af49', '#f3718b', '#63e7ba'][i]}
            dot={false}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
      <small>
        {t(
          'RMS resistive solution · phase traces only. No LC transients.',
          '저항성 RMS 해석 · 상별 파형 표시 전용. LC 과도응답 미지원.',
        )}
      </small>
    </>
  )
}
function Inspector({ o }: { o: Component }) {
  const { project } = useEditor(),
    t = useT(),
    w = useWord(),
    e = o.electric,
    k = o.kind,
    c = project.control,
    a = active?.electrical,
    r = a?.result?.readings.get(o.id)
  const patch = (v: Partial<typeof e>) => change(o, { electric: { ...e, ...v } })
  const drive = (v: Partial<Item['drive']>) => change(o, { drive: { ...o.drive, ...v } })
  function n(key: keyof typeof e, name: string, min = 0, max = 1e6, step = 0.1) {
    return (
      <Num
        name={name}
        value={e[key] as number}
        min={min}
        max={max}
        step={step}
        on={(v) => patch({ [key]: key === 'poles' ? Math.round(v) : v })}
      />
    )
  }
  const linked = c.wires.filter((x) => pins(o).includes(x.a) || pins(o).includes(x.b))
  return (
    <>
      <h3>{w(k)}</h3>
      <input
        aria-label="Component name"
        maxLength={80}
        defaultValue={o.name}
        onBlur={(x) => {
          if (x.target.value.trim() && o.name !== x.target.value)
            change(o, { name: x.target.value.trim() })
        }}
      />
      {has(pending, k) && (
        <p role="alert">{t('Symbol only · model pending', '기호만 지원 · 계산 준비 중')}</p>
      )}
      {r && (
        <div className="meter">
          {r.v.toFixed(4)} V　{r.i.toFixed(5)} A<br />
          {r.w.toFixed(4)} W　
          {a?.result?.equivalent ? +a.result.equivalent.toPrecision(5) + ' Ω eq' : '—'}
        </div>
      )}
      {has(sources, k) && (
        <>
          {n('voltage', k === 'AC Power Supply' ? 'V RMS' : 'V')}
          {n('limit', 'I max A', 0.001)}
          {k === 'Battery' && (
            <>
              {n('capacity', 'Ah', 0.001)}
              <p>{a?.charge.toFixed(5)} Ah</p>
            </>
          )}
        </>
      )}
      {k === 'AC Power Supply' && (
        <>
          <Pick name="Wave" value={e.wave} options={waveforms} on={(wave) => patch({ wave })} />
          {n('hz', 'Hz')}
          {n('phase', 'φ °', -360, 360)}
          <Pick
            name="φ"
            value={e.phases}
            options={['1', '3'] as const}
            on={(phases) => patch({ phases })}
          />
        </>
      )}
      {(k.includes('Resistor') || has(loads, k) || has(relays, k)) && n('resistance', 'R Ω', 0.00001)}
      {has(switches, k) && (
        <>
          <Check name={t('Actuated', '조작')} value={e.switch} on={(v) => patch({ switch: v })} />
          {k.includes('Contact') && (
            <label>
              {t('Linked coil', '연결 코일')}
              <select value={e.coil} onChange={(x) => patch({ coil: x.target.value })}>
                <option value="">—</option>
                {project.objects
                  .filter((x) => has(relays, x.kind))
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </>
      )}
      {has(relays, k) && (
        <>
          {n('voltage', 'V coil', 0.01)}
          {n('delay', 'ON s')}
          {n('release', 'OFF s')}
          <p>{a?.coils.has(o.id) ? '● ON' : '○ OFF'}</p>
        </>
      )}
      {has(protection, k) && (
        <>
          {n('trip', 'Trip A', 0.0001)}
          {k === 'Earth Leakage Circuit Breaker' && n('leak', 'Leak A')}
          {a?.trips.has(o.id) && <strong>TRIP</strong>}
        </>
      )}
      {k === 'Control Cabinet' && (
        <Check name={t('Door open', '문 열기')} value={e.door} on={(door) => patch({ door })} />
      )}
      {k === 'Electric Motor' && (
        <>
          <Pick name="Motor" value={e.motor} options={motorTypes} on={(motor) => patch({ motor })} />
          {n('hz', 'Hz')}
          {n('poles', 'Poles', 2, 40, 2)}
          {n('slip', 'Slip', 0, 0.99, 0.01)}
          {n('efficiency', 'η', 0.01, 1, 0.01)}
          {(['running', 'reverse'] as const).map((key) => (
            <Check key={key} name={key} value={o.drive[key]} on={(v) => drive({ [key]: v })} />
          ))}
          {(['rpm', 'torque', 'load', 'accel', 'decel'] as const).map((key) => (
            <Num
              key={key}
              name={key}
              value={o.drive[key]}
              min={1}
              max={10000}
              on={(v) => drive({ [key]: v })}
            />
          ))}
          <p>
            {a?.motorStatus.get(o.id)} · Ns {synchronous(e.hz, e.poles).toFixed(2)} RPM ·{' '}
            {active?.motion.state.get(o.id)?.rpm.toFixed(2)} RPM
          </p>
          {Object.entries(a?.motorData.get(o.id) ?? {}).map(([label, n]) => (
            <div key={label} className="spread">
              {label}
              <b>{+n.toFixed(3)}</b>
            </div>
          ))}
          <small>
            {t(
              'Speed ramp and load estimate. PLC commands override settings.',
              '속도 램프와 부하 근사. PLC 명령이 우선합니다.',
            )}
          </small>
        </>
      )}
      {has(meters, k) && (
        <>
          {!c.isolated ? (
            <small>
              {t(
                'Resistance and continuity require isolation.',
                '저항·도통 측정은 전원 격리가 필요합니다.',
              )}
            </small>
          ) : r && ['Multimeter', 'Ohmmeter'].includes(k) ? (
            <p>
              {r.r.toFixed(4)} Ω · {r.r < 1 ? '●' : '○'}
            </p>
          ) : null}
        </>
      )}
      {(has(meters, k) || has(sources, k) || k.includes('Resistor')) && (
        <details open={k === 'AC Power Supply' || k === 'Oscilloscope'}>
          <summary>{t('Oscilloscope', '오실로스코프')}</summary>
          {n('timeScale', 's', 0.001, 10, 0.005)}
          {n('scale', 'V / div', 0.001)}
          <Scope o={o} />
        </details>
      )}
      {linked.map((x) => (
        <button key={x.id} onClick={() => update({ wires: c.wires.filter((y) => y !== x) })}>
          × {x.a.slice(0, 5)}:{x.a.at(-1)} → {x.b.slice(0, 5)}:{x.b.at(-1)}
        </button>
      ))}
    </>
  )
}
export function ElectricalPanel({ tab }: { tab: string }) {
  const { project, ko } = useEditor(),
    c = project.control,
    t = useT(),
    w = useWord(),
    o = useSelected(),
    a = active?.electrical,
    j = lesson(c.lab)
  live((s) => s.data)
  return (
    <div className="electric">
      <h3>{t('Virtual training · no external I/O', '가상 실습 · 외부 입출력 없음')}</h3>
      {a?.error && <p role="alert">{w(a.error)}</p>}
      {a?.alarms.map((x, i) => (
        <p key={i} role="alert">
          {x}
        </p>
      ))}
      {a?.stopLatch && (
        <p role="alert">{t('Stopped · clear cause and reset PLC', '정지 · 원인 해소 후 PLC 초기화')}</p>
      )}
      {a?.result?.open && <p>{w('Open circuit')}</p>}
      <Check
        name={t('Isolate power', '전원 격리')}
        value={c.isolated}
        on={(isolated) => update({ isolated })}
      />
      {tab === 'Experiment' && (
        <>
          <h3>{[...labs, ...presets][c.lab]?.[+ko]}</h3>
          <strong>{theory[j]}</strong>
          <p>
            {t(
              'Run, change a selected parameter or HMI input and compare the analysis trace. Stop restores the initial design.',
              '실행 후 선택 부품의 값이나 HMI 입력을 바꾸고 분석 곡선을 비교하세요. 정지하면 초기 설계로 돌아갑니다.',
            )}
          </p>
          <button
            onClick={() => {
              const name = prompt('Project', project.name + ' copy')?.trim()
              if (name && name.length <= 80) {
                set({ project: { ...project, name, id: id() } })
                save()
              }
            }}
          >
            {t('Save as new project', '새 프로젝트로 저장')}
          </button>
        </>
      )}
      {tab === 'PLC' ? (
        <Scan />
      ) : tab === 'Sensor' ? (
        <Bindings />
      ) : tab === 'Automation' ? (
        <>
          <HMISettings />
          <Scan />
        </>
      ) : tab === 'Analysis' ? (
        <Analysis />
      ) : tab === 'Control' ? (
        <>
          <PID />
          <Bindings />
        </>
      ) : (
        <>
          {project.objects
            .filter(component)
            .filter((x) =>
              tab === 'Motor'
                ? x.kind === 'Electric Motor'
                : tab === 'Power'
                  ? has(sources, x.kind)
                  : has(switches, x.kind),
            )
            .map((x) => (
              <button key={x.id} onClick={() => select(x.id)}>
                {x.name} {x.electric.switch ? '●' : ''}
              </button>
            ))}
          {o && component(o) ? (
            <Inspector o={o} key={o.id} />
          ) : (
            <p>{t('Select a component or open an experiment.', '부품을 선택하거나 실험을 여세요.')}</p>
          )}
          <Calculator />
        </>
      )}
      <small>
        {t(
          'Illustrative symbols and logic. Not certified for installation or protection.',
          '교육용 기호와 논리입니다. 시공·보호 설계 인증용이 아닙니다.',
        )}
      </small>
    </div>
  )
}
