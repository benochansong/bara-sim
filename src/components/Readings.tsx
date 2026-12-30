export const fmt = (x: number) => Number(x.toPrecision(6)).toString()
export function Data({ data }: { data: Record<string, unknown> }) {
  return (
    <>
      {Object.entries(data)
        .filter(([, v]) => v != null)
        .map(([key, v]) => (
          <div className="fPair" key={key}>
            <span>{key}</span>
            <b>
              {typeof v === 'number'
                ? fmt(v)
                : Array.isArray(v)
                  ? v.flat().map(fmt).join(' · ')
                  : String(v)}
            </b>
          </div>
        ))}
    </>
  )
}
export function Chart({ rows }: { rows: number[][] }) {
  const a = rows.map((x) => x[0]),
    b = rows.map((x) => x[1])
  const x = Math.min(...a),
    y = Math.min(...b),
    w = Math.max(...a) - x || 1,
    h = Math.max(...b) - y || 1
  return (
    <>
      <svg style={{ width: '100%', height: 'auto', background: '#091421' }} viewBox="0 0 260 110">
        <polyline
          fill="none"
          stroke="#3addc8"
          points={rows
            .map(([a, b]) => [10 + ((a - x) * 240) / w, 100 - ((b - y) * 90) / h].join(','))
            .join(' ')}
        />
      </svg>
      <small>
        x {fmt(x)} … {fmt(Math.max(...a))} · y {fmt(y)} … {fmt(Math.max(...b))}
      </small>
    </>
  )
}
