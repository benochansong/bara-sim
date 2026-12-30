import { useState } from 'react'
import { LineChart, Line, YAxis, XAxis, Tooltip } from 'recharts'
import { useEditor, useT } from '../../stores/editor'
import { active, live } from '../../core/simulation/Runtime'
import { id } from '../../core/project/model'
import { Num, Check } from '../../components/Fields'
import { input, address, writable } from './plc'
import {
  instructions,
  rung,
  signals,
  commands,
  actuator,
  sensor,
  widgets,
  widget,
  type Control,
} from './catalog'
import { useWord, update } from './ui'
export function Pick<T extends string>({
  name,
  value,
  options,
  on,
}: {
  name: string
  value: T
  options: readonly T[]
  on: (x: T) => void
}) {
  const w = useWord()
  return (
    <label className="spread">
      {w(name)}
      <select aria-label={name} value={value} onChange={(e) => on(e.target.value as T)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {w(x)}
          </option>
        ))}
      </select>
    </label>
  )
}
function Target({ name, value, on }: { name: string; value: string; on: (v: string) => void }) {
  const objects = useEditor((s) => s.project.objects),
    w = useWord()
  return (
    <label className="spread">
      {w(name)}
      <select value={value} onChange={(e) => on(e.target.value)}>
        <option value="">—</option>
        {objects.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function PLCEditor() {
  const c = useEditor((s) => s.project.control),
    t = useT(),
    program = c.program
  live((s) => s.data)
  const plc = active?.electrical.plc
  const sequence = (i: number) => {
    const make = (when: string, dest: string, op = 'OUT', args = '') =>
      rung.parse({ id: id(), when, dest, op, args })
    const base = make('I0.0 & !I0.1 | Q0.0 & !I0.1', 'Q0.0')
    const rows = [
      [base],
      [base, make('Q0.0', 'T0', 'TON', '2'), make('T0', 'Q0.1')],
      [make('I0.2 & I0.3 | !I0.2 & I0.0', 'Q0.0')],
      [
        base,
        make('Q0.0', 'T0', 'TON', '3'),
        make('Q0.0 & !T0', 'Q0.1'),
        make('T0', 'T1', 'TON', '0.2'),
        make('Q0.0 & T1', 'Q0.2'),
      ],
    ]
    update({
      program: rows[i],
      interlock: i === 3 ? 'Q0.1 Q0.2' : '',
      inputs: { ...c.inputs, 'I0.0': 0, 'I0.1': 0, 'I0.2': 0, 'I0.3': 0 },
    })
  }
  const [picked, pick] = useState('')
  const blocks = program.filter((x) => x.block)
  function add(block: boolean) {
    update({
      program: [
        ...program,
        rung.parse({
          id: id(),
          block,
          dest: 'M' + Math.floor(program.length / 8) + '.' + (program.length % 8),
          op: block ? 'AND' : 'OUT',
          when: block ? '' : 'I0.0',
          args: block ? 'I0.0 I0.1' : '',
        }),
      ],
    })
  }
  return (
    <div className="schema">
      <div className="bar">
        <button onClick={() => add(false)}>+ {t('Rung', '래더 행')}</button>
        <button onClick={() => add(true)}>+ {t('Block', '기능 블록')}</button>
        <small>NO I0.0　 NC !I0.1　 AND &　 OR |　 AI0&gt;5</small>
      </div>
      <div className="ladder">
        <details>
          <summary>{t('Replace program with sequence template', '시퀀스 예제로 프로그램 교체')}</summary>
          {['Latch · stop priority', 'Sequential', 'Auto / manual', 'Y–Δ logic'].map((k, i) => (
            <button key={k} onClick={() => sequence(i)}>
              {t(k, ['정지 우선 자기유지', '순차 운전', '자동·수동', 'Y–Δ 제어 논리'][i])}
            </button>
          ))}
        </details>
        {blocks.length > 0 && (
          <div className="blocks">
            <small>
              {t(
                'Connect an output to an input by clicking the two pins.',
                '출력 핀과 입력 핀을 차례로 눌러 연결하세요.',
              )}
            </small>
            {blocks.map((b) => (
              <div className="bar" key={b.id}>
                <button
                  disabled={!picked}
                  onClick={() => {
                    update({
                      program: program.map((x) =>
                        x === b ? { ...x, args: (x.args + ' ' + picked).trim() } : x,
                      ),
                    })
                    pick('')
                  }}
                >
                  ○ {b.args || 'IN'}
                </button>
                <strong>→ {b.op} →</strong>
                <button className={picked === b.dest ? 'active' : ''} onClick={() => pick(b.dest)}>
                  {b.dest} · {plc?.memory[b.dest] ?? 0} ●
                </button>
              </div>
            ))}
          </div>
        )}
        <p>
          {t(
            'Logic scan · IEC concepts only. Inputs separated by spaces. Timer presets in seconds.',
            '가상 논리 스캔 · IEC 개념 참고. 입력은 공백으로 구분하며 타이머는 초 단위입니다.',
          )}
        </p>
        {program.map((r, i) => {
          function patch(v: Partial<typeof r>) {
            update({ program: program.map((x) => (x === r ? { ...x, ...v } : x)) })
          }
          const s = plc?.states.get(r.id)
          return (
            <div key={r.id} className={'rung ' + (plc?.paths.get(r.id) ? 'hot' : '')}>
              <div className="bar">
                <b>
                  {r.block ? 'FBD' : 'LD'} {i + 1}
                </b>
                <input
                  placeholder={t('Comment', '주석')}
                  value={r.comment}
                  onChange={(e) => patch({ comment: e.target.value })}
                />
                <button
                  onClick={() =>
                    update({
                      program: [...program.slice(0, i + 1), { ...r, id: id() }, ...program.slice(i + 1)],
                    })
                  }
                >
                  +
                </button>
                <button onClick={() => update({ program: program.filter((x) => x !== r) })}>×</button>
              </div>
              <div className="logic">
                <div>
                  {r.when.split('|').map((branch, b) => (
                    <div key={b}>
                      {branch.split('&').map((x, j) => (
                        <span key={j} style={{ color: plc?.memory[x.trim()] ? '#43edaf' : undefined }}>
                          ─┤{x.trim() || '1'}├─
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
                <strong>
                  {' '}
                  → {r.op} ({r.dest}) {plc?.memory[r.dest] ?? 0}　{s?.count || s?.t.toFixed(2)}
                </strong>
              </div>
              <div className="row">
                <input
                  aria-label="Condition"
                  placeholder="I0.0 & !I0.1 | M0.0"
                  value={r.when}
                  onChange={(e) => patch({ when: e.target.value })}
                />
                <select
                  aria-label="Instruction"
                  value={r.op}
                  onChange={(e) => patch({ op: e.target.value as typeof r.op })}
                >
                  {instructions.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <input
                  aria-label="Arguments"
                  placeholder="Args / PT"
                  value={r.args}
                  onChange={(e) => patch({ args: e.target.value })}
                />
                <input
                  aria-label="Destination"
                  className={writable.test(r.dest) ? '' : 'bad'}
                  value={r.dest}
                  onChange={(e) => patch({ dest: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
export function Bindings() {
  const { project } = useEditor(),
    c = project.control,
    t = useT(),
    a = active?.electrical
  return (
    <>
      <button
        onClick={() =>
          update({
            sensors: [...c.sensors, sensor.parse({ id: id(), source: project.objects[0]?.id ?? '' })],
          })
        }
      >
        + {t('Sensor', '센서')}
      </button>
      {c.sensors.map((s, i) => {
        function patch(v: Partial<typeof s>) {
          update({ sensors: c.sensors.map((x) => (x === s ? { ...x, ...v } : x)) })
        }
        return (
          <details key={s.id} open>
            <summary>
              {s.address}　{a?.readings[s.address]?.toFixed(3)}
            </summary>
            <Target name="Source" value={s.source} on={(source) => patch({ source })} />
            <Pick name="Signal" value={s.type} options={signals} on={(type) => patch({ type })} />
            {s.type === 'Robot Output' && (
              <input
                value={s.tag}
                onChange={(e) => patch({ tag: e.target.value.toUpperCase() })}
                title="Robot output"
              />
            )}
            {s.type === 'Fluid sensor' && (
              <select value={s.tag} onChange={(e) => patch({ tag: e.target.value })}>
                <option value="">—</option>
                {project.objects
                  .find((x) => x.id === s.source)
                  ?.line?.sensors.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            )}
            <input
              className={input.test(s.address) ? '' : 'bad'}
              value={s.address}
              onChange={(e) => patch({ address: e.target.value.toUpperCase() })}
            />
            {(['low', 'high', 'delay', 'bias', 'alarm'] as const).map((k) => (
              <Num
                name={k}
                key={k}
                min={k === 'delay' ? 0 : -1e9}
                max={1e9}
                value={s[k]}
                on={(v) => patch({ [k]: v })}
              />
            ))}
            <button onClick={() => update({ sensors: c.sensors.filter((_, j) => j !== i) })}>×</button>
          </details>
        )
      })}
      <button
        onClick={() =>
          update({
            actuators: [
              ...c.actuators,
              actuator.parse({ id: id(), target: project.objects[0]?.id ?? '' }),
            ],
          })
        }
      >
        + {t('Actuator', '액추에이터')}
      </button>
      {c.actuators.map((b) => {
        function patch(v: Partial<typeof b>) {
          update({ actuators: c.actuators.map((x) => (x === b ? { ...x, ...v } : x)) })
        }
        return (
          <details key={b.id} open>
            <summary>
              {b.address} → {b.action}
            </summary>
            <Target name="Target" value={b.target} on={(target) => patch({ target })} />
            <Pick name="Action" value={b.action} options={commands} on={(action) => patch({ action })} />
            <input
              className={address.test(b.address) ? '' : 'bad'}
              value={b.address}
              onChange={(e) => patch({ address: e.target.value.toUpperCase() })}
            />
            <Num name="×" value={b.scale} on={(scale) => patch({ scale })} />
            <button onClick={() => update({ actuators: c.actuators.filter((x) => x !== b) })}>×</button>
          </details>
        )
      })}
    </>
  )
}
export function Scan() {
  const c = useEditor((s) => s.project.control),
    t = useT(),
    a = active?.electrical,
    [key, K] = useState('I0.0')
  return (
    <>
      <Check name={t('PLC run', 'PLC 운전')} value={c.running} on={(running) => update({ running })} />
      <button
        disabled={!a}
        onClick={() => {
          a?.single()
          active?.single()
        }}
      >
        {t('Single scan', '단일 스캔')}
      </button>
      <Num
        name="Scan · s"
        value={c.period}
        min={0.005}
        max={10}
        step={0.005}
        on={(period) => update({ period })}
      />
      <label>
        {t('Mutually exclusive outputs', '상호 배타 출력')}
        <input
          placeholder="Q0.0 Q0.1"
          value={c.interlock}
          onChange={(e) => update({ interlock: e.target.value })}
        />
      </label>
      <h3>{t('Input image', '입력 메모리')}</h3>
      <div className="bar">
        <input value={key} onChange={(e) => K(e.target.value.toUpperCase())} />
        <button
          disabled={!input.test(key)}
          onClick={() => update({ inputs: { ...c.inputs, [key]: 0 } })}
        >
          +
        </button>
      </div>
      {Object.entries(c.inputs).map(([k, v]) =>
        k.startsWith('AI') ? (
          <Num
            key={k}
            name={k}
            value={v}
            on={(value) => update({ inputs: { ...c.inputs, [k]: value } })}
          />
        ) : (
          <Check
            key={k}
            name={k}
            value={!!v}
            on={(value) => update({ inputs: { ...c.inputs, [k]: +value } })}
          />
        ),
      )}
      <h3>
        {a?.plc.scans} scans · {a?.plc.ms.toFixed(3)} ms
      </h3>
      {Object.entries(a?.plc.memory ?? {}).map(([k, v]) => (
        <div key={k} className="spread">
          {k}
          <strong>{+v.toFixed(5)}</strong>
        </div>
      ))}
    </>
  )
}
function setInput(c: Control, k: string, v: number) {
  if (input.test(k)) update({ inputs: { ...c.inputs, [k]: v } })
}
export function HMI() {
  const c = useEditor((s) => s.project.control),
    data = live((s) => s.data),
    a = active?.electrical,
    t = useT()
  return (
    <div className="schema">
      <div className="bar">HMI　/　{t('Virtual devices only', '가상 설비 전용')}</div>
      <div className="hmi">
        {c.widgets.map((x) => {
          const v = a?.plc.memory[x.address] ?? c.inputs[x.address] ?? 0,
            u = Math.min(1, Math.max(0, v / x.max)),
            type = x.type
          return (
            <div key={x.id} style={{ left: x.x, top: x.y, width: x.w, height: x.h, color: x.color }}>
              <small>
                {x.label} · {x.address}
              </small>
              {['Start', 'Stop', 'Toggle'].includes(type) ? (
                <button
                  disabled={!input.test(x.address)}
                  onClick={() =>
                    setInput(c, x.address, type === 'Start' ? 1 : type === 'Stop' ? 0 : +!v)
                  }
                >
                  {type}　{v ? '●' : '○'}
                </button>
              ) : type === 'Slider' ? (
                <input
                  type="range"
                  min={0}
                  max={x.max}
                  value={v}
                  onChange={(e) => setInput(c, x.address, +e.target.value)}
                />
              ) : type === 'Lamp' || type === 'Status' ? (
                <b>{v ? '● ON' : '○ OFF'}</b>
              ) : type === 'Alarm' ? (
                <span>{a?.error || a?.alarms.join(', ') || (a?.stopLatch ? 'STOP' : '—')}</span>
              ) : type === 'Trend' ? (
                <LineChart width={x.w - 18} height={Math.max(10, x.h - 26)} data={data.slice(-80)}>
                  <Line
                    dataKey={(d) => d[x.address]}
                    stroke={x.color}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              ) : type === 'Analog' ? (
                <div className="dial">
                  <b style={{ transform: 'rotate(' + (u * 180 - 90) + 'deg)' }}>↑</b>
                </div>
              ) : (
                <>
                  <b>{+v.toFixed(2)}</b>
                  {type !== 'Number' && <progress value={u} />}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
export function HMISettings() {
  const c = useEditor((s) => s.project.control),
    t = useT()
  return (
    <>
      <button
        onClick={() =>
          update({
            widgets: [
              ...c.widgets,
              widget.parse({ id: id(), label: 'HMI', y: 10 + c.widgets.length * 64 }),
            ],
          })
        }
      >
        + {t('Widget', '표시 요소')}
      </button>
      {c.widgets.map((x) => {
        function patch(v: Partial<typeof x>) {
          update({ widgets: c.widgets.map((y) => (x === y ? { ...y, ...v } : y)) })
        }
        return (
          <details key={x.id}>
            <summary>
              {x.label} · {x.address}
            </summary>
            <Pick name="Display" value={x.type} options={widgets} on={(type) => patch({ type })} />
            <input value={x.label} onChange={(e) => patch({ label: e.target.value })} />
            <input
              className={address.test(x.address) ? '' : 'bad'}
              value={x.address}
              onChange={(e) => patch({ address: e.target.value.toUpperCase() })}
            />
            <input type="color" value={x.color} onChange={(e) => patch({ color: e.target.value })} />
            {(['x', 'y', 'w', 'h', 'max'] as const).map((k) => (
              <Num
                name={k}
                key={k}
                value={x[k]}
                max={k === 'max' ? 1e6 : 3000}
                min={k === 'x' || k === 'y' ? 0 : 1}
                step={5}
                on={(v) => patch({ [k]: v })}
              />
            ))}
            <button onClick={() => update({ widgets: c.widgets.filter((y) => x !== y) })}>×</button>
          </details>
        )
      })}
    </>
  )
}
export function PID() {
  const p = useEditor((s) => s.project.control.pid),
    data = live((s) => s.data),
    patch = (v: Partial<typeof p>) => update({ pid: { ...p, ...v } })
  return (
    <>
      <Check name="PID" value={p.enabled} on={(enabled) => patch({ enabled })} />
      <Pick
        name="Mode"
        value={p.mode}
        options={['P', 'PI', 'PD', 'PID', 'Manual'] as const}
        on={(mode) => patch({ mode })}
      />
      {(['input', 'output'] as const).map((k) => (
        <label key={k}>
          {k}
          <input value={p[k]} onChange={(e) => patch({ [k]: e.target.value })} />
        </label>
      ))}
      {(['setpoint', 'kp', 'ki', 'kd', 'min', 'max', 'period', 'filter', 'manual'] as const).map((k) => (
        <Num
          key={k}
          name={k}
          value={p[k]}
          min={k === 'period' ? 0.005 : k === 'filter' ? 0 : -1e6}
          step={0.01}
          on={(v) => patch({ [k]: v })}
        />
      ))}
      <p>SP · PV · Error · Output</p>
      <LineChart width={242} height={170} data={data.slice(-120)}>
        <XAxis dataKey="Time" hide />
        <YAxis width={42} />
        <Tooltip contentStyle={{ background: '#102030' }} />
        {['SP', 'PV', 'Error', 'Output'].map((k, i) => (
          <Line
            key={k}
            dataKey={k}
            stroke={['#ecaa42', '#43cafe', '#f47791', '#67e5a4'][i]}
            isAnimationActive={false}
            dot={false}
          />
        ))}
      </LineChart>
    </>
  )
}
