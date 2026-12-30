import { useState, useRef, useMemo } from 'react'
import { useEditor, edit, set, useT } from '../../stores/editor'
import { select, batch } from '../../core/project/actions'
import { graph, ports, domain } from '../../core/multiphysics/graph'
import { link, type Link } from '../../core/multiphysics/schema'
import { active, live } from '../../core/simulation/Runtime'
type Point = [number, number]
const colors: Record<string, string> = {
  Electrical: '#f7ca54',
  Mechanical: '#91caff',
  Fluid: '#1ed4df',
  Thermal: '#ff875f',
  Signal: '#b4a2fa',
}
export function SystemGraph() {
  const { project: p, selection, run } = useEditor(),
    t = useT(),
    u = active?.unified
  live((s) => s.data)
  const net = useMemo(() => graph(p), [p]),
    [pending, P] = useState(''),
    [delay, D] = useState(false),
    [warning, W] = useState(''),
    [zoom, Z] = useState(1),
    [pan, A] = useState<Point>([0, 0]),
    [moving, M] = useState<{ id: string; point: Point }>(),
    ref = useRef<{ x: number; y: number; at: Point; id: string } | undefined>(undefined)
  const items = p.objects,
    s = p.system,
    xy = new Map(
      items.map((o, i) => [
        o.id,
        (moving?.id === o.id
          ? moving.point
          : (s.layout[o.id] ?? [20 + (i % 4) * 219, 20 + Math.floor(i / 4) * 200])) as Point,
      ]),
    )
  function start(e: React.PointerEvent, id: string) {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    ref.current = { x: e.clientX, y: e.clientY, at: xy.get(id) ?? pan, id }
    if (id) select(id, e.shiftKey)
  }
  function save(patch: Partial<typeof s>) {
    set({ run: 'ready' })
    edit({ system: { ...s, enabled: true, ...patch } })
  }
  function wire(e: Link) {
    const links = [...s.links, e],
      g = graph({ ...p, system: { ...s, links } })
    const issue = g.issues.find((x) => x.code !== 'MISSING_INPUT')
    if (issue) {
      W(issue.code + ' · ' + issue.detail)
      return
    }
    save({ links })
    P('')
    W('')
  }
  const bounds = [...xy.values()],
    l = Math.min(0, ...bounds.map((x) => x[0])),
    b = Math.min(0, ...bounds.map((x) => x[1])),
    w = Math.max(...bounds.map((x) => x[0]), 0) - l + 210,
    h = Math.max(0, ...bounds.map((x) => x[1])) - b + 190
  const list = [...s.links]
  // Existing domain references are read-only lines.
  for (const o of items) {
    const add = (from: string | undefined, out: string) => {
      if (from && xy.has(from))
        list.push({ from, out, to: o.id, input: 'native', delayed: false, initial: 0 })
    }
    add(o.equipment.motor, 'Mechanical')
    add(o.equipment.next, 'Material')
    add(o.power?.bus, 'Energy')
    add(o.building?.pipe, 'Fluid')
    add(o.line?.from, 'Fluid')
    add(o.building?.zone, 'Thermal')
    add(o.air?.plane?.origin, 'Aviation')
    add(o.transit?.car?.origin, 'Transport')
  }
  return (
    <div
      style={{
        height: '42%',
        minHeight: 150,
        position: 'relative',
        background: '#081521',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div className="bar">
        <button
          onClick={() => {
            save({ layout: {} })
            A([0, 0])
            Z(1)
          }}
        >
          {t('Auto layout', '자동 배치')}
        </button>
        <button onClick={() => Z(Math.max(0.1, zoom * 0.8))}>−</button>
        <button onClick={() => Z(Math.min(3, zoom * 1.25))}>+</button>
        <button
          onClick={() => {
            Z(Math.min(1, 650 / w, 220 / h))
            A([0, 0])
          }}
        >
          Fit
        </button>
        <button
          onClick={() => {
            const group = crypto.randomUUID()
            edit({ objects: items.map((o) => (selection.includes(o.id) ? { ...o, group } : o)) })
          }}
        >
          {t('Group', '그룹')}
        </button>
        <button
          onClick={() =>
            edit({
              objects: items.map((o) => (selection.includes(o.id) ? { ...o, group: '' } : o)),
            })
          }
        >
          {t('Ungroup', '그룹 해제')}
        </button>
        <button onClick={() => batch('delete')}>{t('Delete', '삭제')}</button>
        <label>
          <input type="checkbox" checked={delay} onChange={(e) => D(e.target.checked)} />
          z⁻¹
        </label>
        <small style={{ color: warning ? '#ff8376' : '#7adad1' }}>
          {warning ||
            (pending
              ? pending.split(':')[1] + ' → IN'
              : t('OUT → IN · drag to move', '출력 → 입력 · 끌어서 이동'))}
        </small>
      </div>
      <svg
        style={{ flex: 1, minHeight: 0, width: '100%', touchAction: 'none' }}
        onPointerDown={(e) => start(e, '')}
        onPointerMove={(e) => {
          const d = ref.current
          if (!d) return
          const f = d.id ? zoom : 1,
            point: Point = [d.at[0] + (e.clientX - d.x) / f, d.at[1] + (e.clientY - d.y) / f]
          if (d.id) M({ id: d.id, point })
          else A(point)
        }}
        onPointerUp={() => {
          if (moving && run === 'ready') save({ layout: { ...s.layout, [moving.id]: moving.point } })
          M(undefined)
          ref.current = undefined
        }}
        onPointerCancel={() => {
          M(undefined)
          ref.current = undefined
        }}
      >
        <g transform={'translate(' + pan.join(' ') + ') scale(' + zoom + ')'}>
          {list.map((e, i) => {
            const a = xy.get(e.from),
              b = xy.get(e.to)
            if (!a || !b) return null
            const f = net.items.get(e.from)!,
              g = net.items.get(e.to)!,
              out = ports(f).filter((x) => x.direction === 'out'),
              ins = ports(g).filter((x) => x.direction === 'in'),
              k = net.registry.get(e.from + ':' + e.out),
              type = e.input === 'native' ? e.out : k?.carrier || 'Signal'
            const x = a[0] + 170,
              y =
                a[1] +
                49 +
                17 *
                  Math.max(
                    0,
                    out.findIndex((v) => v.name === e.out),
                  ),
              X = b[0],
              Y =
                b[1] +
                49 +
                17 *
                  Math.max(
                    0,
                    ins.findIndex((v) => v.name === e.input),
                  ),
              color = colors[type] ?? '#74b89e',
              v = u?.kernel.bus.data.get(e.from + ':' + e.out)
            return (
              <g key={i} pointerEvents="none">
                <path
                  fill="none"
                  stroke={color}
                  strokeDasharray={e.delayed ? '4 3' : undefined}
                  d={
                    'M' +
                    x +
                    ' ' +
                    y +
                    ' C' +
                    (x + 65) +
                    ' ' +
                    y +
                    ' ' +
                    (X - 65) +
                    ' ' +
                    Y +
                    ' ' +
                    X +
                    ' ' +
                    Y
                  }
                  strokeWidth={v && k?.carrier ? Math.min(6, 1 + Math.log10(1 + v.value)) : 1.5}
                />
                <text fill={color} fontSize={9} textAnchor="middle" x={(x + X) / 2} y={(y + Y) / 2 - 6}>
                  {type} →
                </text>
              </g>
            )
          })}
          {items.map((o) => {
            const pos = xy.get(o.id)!,
              vs = ports(o),
              error = net.issues.some((x) => x.id === o.id) || u?.faultId === o.id
            return (
              <g
                key={o.id}
                transform={'translate(' + pos.join(' ') + ')'}
                onPointerDown={(e) => start(e, o.id)}
                style={{ cursor: 'grab' }}
              >
                <rect
                  width="170"
                  height={
                    64 +
                    17 *
                      Math.max(
                        1,
                        ...['in', 'out'].map((k) => vs.filter((v) => v.direction === k).length),
                      )
                  }
                  rx="6"
                  fill="#12273b"
                  stroke={error ? '#ff7868' : selection.includes(o.id) ? '#41e4cd' : '#39536d'}
                />
                <text x="10" y="16" fill="#f2f8ff" fontSize="12">
                  {o.name.slice(0, 21)}
                </text>
                <text x="10" y="31" fontSize="10" fill="#85a8c4">
                  {domain(o)} · {o.id.slice(0, 4)} {o.group ? ' ◈' : ''}
                </text>
                {['in', 'out'].map((side) =>
                  vs
                    .filter((v) => v.direction === side)
                    .map((v, i) => {
                      const output = side === 'out',
                        x = output ? 170 : 0,
                        color = colors[v.carrier || 'Signal'],
                        value = u?.kernel.bus.data.get(v.id)
                      return (
                        <g
                          key={v.id}
                          data-port={v.id}
                          style={{ cursor: 'crosshair' }}
                          transform={'translate(' + x + ' ' + (49 + i * 17) + ')'}
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            if (output) {
                              P(v.id)
                              W('')
                            } else if (pending) {
                              const [from, out] = pending.split(':')
                              wire(link.parse({ from, out, to: o.id, input: v.name, delayed: delay }))
                            }
                          }}
                        >
                          <title>
                            {v.name} · {value?.value ?? '—'} {v.unit}
                          </title>
                          <circle r="5" fill={pending === v.id ? 'white' : color} />
                          <text
                            x={output ? -8 : 8}
                            y="3"
                            textAnchor={output ? 'end' : 'start'}
                            fill={color}
                            fontSize="9"
                          >
                            {v.name} {v.unit}
                          </text>
                        </g>
                      )
                    }),
                )}
              </g>
            )
          })}
        </g>
      </svg>
      <svg
        viewBox={[l, b, w, h].join(' ')}
        style={{
          position: 'absolute',
          right: 8,
          bottom: 6,
          width: 86,
          height: 52,
          background: '#142a3edb',
          border: '1px solid #32485c',
          pointerEvents: 'none',
        }}
      >
        {items.map((o) => (
          <rect
            key={o.id}
            x={xy.get(o.id)![0]}
            y={xy.get(o.id)![1]}
            width={165}
            height={108}
            fill={selection.includes(o.id) ? '#48dcc4' : '#5983a6'}
          />
        ))}
      </svg>
    </div>
  )
}
