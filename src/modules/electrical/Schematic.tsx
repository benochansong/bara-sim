import { useRef, useState, type PointerEvent } from 'react'
import { useEditor, useT, edit, set } from '../../stores/editor'
import { select, batch } from '../../core/project/actions'
import { id } from '../../core/project/model'
import { live, active } from '../../core/simulation/Runtime'
import { component, pins, type Component, conducting } from './circuit'
import { has, relays, switches, sources, meters, protection } from './catalog'
import { update, useWord } from './ui'
function Symbol({ o }: { o: Component }) {
  const e = o.electric,
    k = o.kind,
    a = active?.electrical
  const closed = conducting(o, a?.coils ?? new Set(), a?.trips ?? new Set())
  if (k === 'Ground Terminal') return <path d="M0 0v9m-18 0h36m-30 6h24m-18 6h12" />
  const lead = <path d="M-42 0H-18M18 0H42" />
  return (
    <>
      {pins(o).length > 0 && lead}
      {has(sources, k) ? (
        <>
          <circle r={18} />
          {e.wave === 'DC' ? <path d="M-12 0h8m-4 -4v8M4 0h8" /> : <path d="M-12 0Q-6 -14 0 0T12 0" />}
        </>
      ) : has(switches, k) || has(protection, k) ? (
        <>
          <circle cx={-18} r={3} />
          <circle cx={18} r={3} />
          <path d={closed ? 'M-18 0H18' : 'M-18 0L15 -16'} />
        </>
      ) : k === 'Lamp' || k === 'Indicator Lamp' ? (
        <>
          <circle r={18} />
          <path d="M-12 -12L12 12M-12 12L12 -12" />
        </>
      ) : has(meters, k) || k === 'Electric Motor' ? (
        <>
          <circle r={18} />
          <text y={5} stroke="none" fill="currentColor">
            {k === 'Electric Motor' ? 'M' : k[0]}
          </text>
        </>
      ) : k === 'Capacitor' ? (
        <path d="M-18 0H-5V-15v30M18 0H5V15v-30" />
      ) : k === 'Inductor' ? (
        <path d="M-18 0q6 -18 12 0t12 0t12 0" />
      ) : k === 'Diode' || k === 'LED' ? (
        <path d="M-18 0H-9V-12L9 0L-9 12V0M9 -12V12M9 0H18" />
      ) : (
        <>
          <rect x={-18} y={-11} width={36} height={22} />
          {has(relays, k) && <path d="M-18 11L18 -11" />}
          {!pins(o).length && (
            <text y={4} stroke="none" fill="currentColor">
              {k.slice(0, 3)}
            </text>
          )}
        </>
      )}
    </>
  )
}
export function Schematic() {
  const { project, selection } = useEditor(),
    c = project.control,
    t = useT(),
    word = useWord()
  live((s) => s.data)
  const el = useRef<SVGSVGElement>(null),
    [start, pick] = useState(''),
    [wire, choose] = useState(''),
    [zoom, Z] = useState(1),
    [offset, pan] = useState([0, 0])
  const drag = useRef<{ id: string; x: number; y: number; original: number[] } | null>(null),
    [delta, move] = useState([0, 0])
  const list = project.objects.filter(component),
    a = active?.electrical
  const loc = (o: Component) => {
    const p = o.electric,
      shift = drag.current?.id && selection.includes(o.id)
    return [p.x + (shift ? delta[0] : 0), p.y + (shift ? delta[1] : 0)]
  }
  const ports = new Map<string, number[]>()
  for (const o of list) {
    const [x, y] = loc(o),
      angle = (o.electric.angle * Math.PI) / 180
    pins(o).forEach((p, i, all) => {
      const l = all.length === 1 ? 0 : i ? 42 : -42
      ports.set(p, [x + l * Math.cos(angle), y + l * Math.sin(angle)])
    })
  }
  // Route leads outwards, then penalize Manhattan paths that cross symbol bodies.
  const centers = new Map(list.map((o) => [o.id, loc(o)]))
  function route(a: string, b: string, l: number[], r: number[], i: number) {
    function stub(key: string, p: number[]) {
      const center = centers.get(key.split(':')[0])!
      const dx = Math.round(p[0] - center[0]),
        dy = Math.round(p[1] - center[1])
      return [p[0] + Math.sign(dx) * 18, p[1] + (dx || dy ? Math.sign(dy) * 18 : -50)]
    }
    const A = stub(a, l),
      B = stub(b, r),
      offset = (i % 5) * 6
    const paths: number[][][] = []
    for (const x of [
      A[0],
      B[0],
      (A[0] + B[0]) / 2,
      Math.min(A[0], B[0]) - 64 - offset,
      Math.max(A[0], B[0]) + 64 + offset,
    ])
      paths.push([A, [x, A[1]], [x, B[1]], B])
    for (const y of [
      A[1],
      B[1],
      (A[1] + B[1]) / 2,
      Math.min(A[1], B[1]) - 52 - offset,
      Math.max(A[1], B[1]) + 52 + offset,
    ])
      paths.push([A, [A[0], y], [B[0], y], B])
    let best = Infinity,
      path = paths[0]
    for (const pts of paths) {
      let cost = 0
      for (let j = 1; j < pts.length; j++) {
        const [x, y] = pts[j - 1],
          [u, v] = pts[j]
        cost += Math.abs(u - x) + Math.abs(v - y)
        for (const [cx, cy] of centers.values())
          if (
            cx + 40 > Math.min(x, u) &&
            cx - 40 < Math.max(x, u) &&
            cy + 28 > Math.min(y, v) &&
            cy - 28 < Math.max(y, v)
          )
            cost += 10000
      }
      if (cost < best) {
        best = cost
        path = pts
      }
    }
    return 'M' + [l, ...path, r].map((p) => p.join(' ')).join(' L')
  }
  function point(e: PointerEvent) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(el.current!.getScreenCTM()!.inverse())
  }
  function connect(p: string) {
    if (start && ports.has(start)) {
      if (start !== p && !c.wires.some((w) => [w.a, w.b].includes(start) && [w.a, w.b].includes(p)))
        update({ wires: [...c.wires, { id: id(), a: start, b: p }] })
      pick('')
    } else pick(p)
  }
  function begin(e: PointerEvent, o?: Component) {
    e.stopPropagation()
    el.current!.setPointerCapture(e.pointerId)
    const p = point(e)
    if (o) {
      if (e.ctrlKey || e.shiftKey || !selection.includes(o.id)) select(o.id, e.ctrlKey || e.shiftKey)
    } else {
      set({ selection: [] })
      pick('')
      choose('')
    }
    drag.current = { id: o?.id ?? '', x: p.x, y: p.y, original: offset }
  }
  function release() {
    if (drag.current?.id && delta.some(Boolean))
      edit({
        objects: project.objects.map((o) =>
          o.electric && selection.includes(o.id) && !o.locked
            ? {
                ...o,
                electric: { ...o.electric, x: o.electric.x + delta[0], y: o.electric.y + delta[1] },
              }
            : o,
        ),
      })
    drag.current = null
    move([0, 0])
  }
  function arrange(mode: string) {
    const g = mode === 'Group' ? id() : '',
      items = list.filter((o) => selection.includes(o.id))
    edit({
      objects: project.objects.map((o) =>
        !component(o) || !selection.includes(o.id)
          ? o
          : mode === 'Rotate'
            ? { ...o, electric: { ...o.electric, angle: (o.electric.angle + 90) % 360 } }
            : mode === 'Align'
              ? {
                  ...o,
                  position: [o.position[0], items[0].position[1], o.position[2]],
                  electric: { ...o.electric, y: items[0].electric.y },
                }
              : { ...o, group: g },
      ),
    })
  }
  return (
    <div className="schema">
      <div className="bar">
        {['Rotate', 'Align', 'Group', 'Ungroup'].map((x) => (
          <button disabled={!selection.length} key={x} onClick={() => arrange(x)}>
            {word(x)}
          </button>
        ))}
        <button disabled={!selection.length} onClick={() => batch('copy')}>
          {t('Copy', '복제')}
        </button>
        <button className={c.snap ? 'active' : ''} onClick={() => update({ snap: !c.snap })}>
          {t('Snap', '맞춤')}
        </button>
        <button
          onClick={() => {
            pan([0, 0])
            Z(1)
          }}
        >
          1:1
        </button>
        {wire ? (
          <button
            onClick={() => {
              update({ wires: c.wires.filter((w) => w.id !== wire) })
              choose('')
            }}
          >
            {t('Delete wire', '배선 삭제')}
          </button>
        ) : (
          <small>
            {start
              ? t('Pick second terminal', '끝 단자 선택')
              : t('Click two terminals to wire', '두 단자를 클릭해 연결')}
          </small>
        )}
      </div>
      <svg
        ref={el}
        viewBox="0 0 680 410"
        onPointerDown={(e) => begin(e)}
        onPointerUp={release}
        onPointerCancel={release}
        onWheel={(e) => Z(Math.max(0.3, Math.min(4, zoom * Math.exp(-e.deltaY * 0.001))))}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const p = point(e),
            step = c.snap ? 10 : 1
          if (!d.id) pan([d.original[0] + p.x - d.x, d.original[1] + p.y - d.y])
          else move([p.x - d.x, p.y - d.y].map((v) => Math.round(v / zoom / step) * step))
        }}
      >
        <defs>
          <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#35536f" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dots)" />
        <g transform={'translate(' + offset.join(' ') + ') scale(' + zoom + ')'}>
          {c.wires.map((w, i) => {
            const l = ports.get(w.a),
              r = ports.get(w.b)
            if (!l || !r) return null
            const d = route(w.a, w.b, l, r, i)
            return (
              <g
                key={w.id}
                data-wire={w.id}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  choose(w.id)
                }}
                fill="none"
              >
                <path d={d} stroke="#0b1521" strokeWidth={7} />
                <path
                  d={d}
                  stroke={
                    w.id === wire
                      ? '#ff9f41'
                      : Math.abs(a?.result?.voltages.get(w.a) ?? 0) > 0.01
                        ? '#45e9b3'
                        : '#688fb3'
                  }
                  strokeWidth={2}
                />
              </g>
            )
          })}
          {list.map((o) => {
            const [x, y] = loc(o),
              r = a?.result?.readings.get(o.id)
            return (
              <g
                key={o.id}
                data-device={o.name}
                transform={'translate(' + x + ' ' + y + ')'}
                onPointerDown={(e) => begin(e, o)}
                style={{
                  cursor: 'move',
                  color: selection.includes(o.id) ? '#59caff' : r?.active ? '#48e1ad' : '#b8cde1',
                }}
                textAnchor="middle"
              >
                <rect
                  x="-38"
                  y="-27"
                  width="76"
                  height="54"
                  rx="6"
                  fill="#101e2f"
                  stroke={selection.includes(o.id) ? '#37cfff' : 'none'}
                />
                <g
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  transform={'rotate(' + o.electric.angle + ')'}
                >
                  <Symbol o={o} />
                </g>
                <text y={o.electric.angle % 180 === 0 ? -32 : -60} fill="currentColor">
                  {o.name}
                </text>
                <text y={o.electric.angle % 180 === 0 ? 41 : 64} fill="#8fa7bf">
                  {r
                    ? Math.abs(r.v).toFixed(2) + 'V · ' + Math.abs(r.i).toFixed(3) + 'A'
                    : has(sources, o.kind)
                      ? o.electric.voltage + 'V'
                      : o.kind.includes('Resistor')
                        ? o.electric.resistance + 'Ω'
                        : ''}
                </text>
              </g>
            )
          })}
          {[...ports].map(([key, [x, y]]) => (
            <circle
              data-pin={key}
              key={key}
              cx={x}
              cy={y}
              r={6}
              stroke="#ffc169"
              strokeWidth="2"
              fill={
                start === key
                  ? '#fff'
                  : c.wires.some((w) => w.a === key || w.b === key)
                    ? '#ffa132'
                    : '#0b1521'
              }
              onPointerDown={(e) => {
                e.stopPropagation()
                connect(key)
              }}
              style={{ cursor: 'crosshair' }}
            />
          ))}
        </g>
      </svg>
    </div>
  )
}
