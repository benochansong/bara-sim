import { useEffect, useMemo, useRef, useState } from 'react'
import { domain, profile, type Config } from '../../core/cfd/model'
import type { Result } from '../../core/cfd/analysis'
import { trace, type Field } from '../../core/cfd/post'
import { fmt } from '../../components/Readings'
import { useT } from '../../stores/editor'
const fields = {
  speed: '|u| · m/s',
  pressure: 'p · Pa',
  u: 'u · m/s',
  v: 'v · m/s',
  vorticity: 'ω · 1/s',
  scalar: 'φ',
  Cp: 'Cp',
  mask: 'Mesh',
}
export default function Plot({
  c,
  result,
  pick,
}: {
  c: Config
  result?: Result
  pick: (i: number) => void
}) {
  const [field, F] = useState<keyof Field>(c.example === 17 ? 'scalar' : 'speed'),
    [overlay, O] = useState('Streamlines'),
    [mesh, M] = useState(false),
    [seed, S] = useState(0.12),
    ref = useRef<HTMLCanvasElement>(null),
    t = useT()
  const { nx, ny } = c
  const grid = useMemo(() => {
    try {
      return domain(c)
    } catch {
      return null
    }
  }, [c])
  const r = result?.field,
    a = r?.[field],
    visible = a?.filter((_, i) => r?.mask[i]),
    lo = visible?.length ? Math.min(...visible) : 0,
    hi = visible?.length ? Math.max(...visible) : 1
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const W = (canvas.width = 1200),
      H = (canvas.height = Math.min(1100, Math.max(380, (1200 * c.H) / c.L || 700)))
    if (!grid) return
    const w = W / nx,
      h = H / ny
    const paths =
      overlay === 'Paths'
        ? result?.paths
        : overlay === 'Streamlines' && r
          ? Array.from({ length: 18 }, (_, i) =>
              trace(r, nx, ny, seed * nx, ((i + 0.5) * ny) / 18, grid.dx, grid.dy, 0, 360),
            )
          : undefined
    const cache = document.createElement('canvas')
    cache.width = W
    cache.height = H
    const b = cache.getContext('2d')!
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i,
          x = i * w,
          y = H - (j + 1) * h,
          f = (a?.[k] ?? 0) - lo
        const fluid = r ? r.mask[k] : grid.mask[(j + 1) * grid.s + i + 1]
        b.fillStyle = !fluid
          ? '#0c1421'
          : !a?.length || field === 'mask'
            ? '#214866'
            : 'hsl(' + (228 - 224 * (hi === lo ? 0.5 : f / (hi - lo))) + ' 78% 48%)'
        b.fillRect(x, y, w + 1, h + 1)
        if (mesh || !r || field === 'mask') {
          b.strokeStyle = '#07182377'
          b.strokeRect(x, y, w, h)
        }
      }
    const peak = r ? Math.max(...r.speed) || 1 : 1
    if (overlay === 'Vectors' && r) {
      b.strokeStyle = 'white'
      b.lineWidth = 1.7
      const skip = Math.max(1, Math.ceil(nx / 34))
      for (let j = 0; j < ny; j += skip)
        for (let i = 0; i < nx; i += skip) {
          const k = i + j * nx
          if (!r.mask[k] || !r.speed[k]) continue
          const x = w * (i + 0.5),
            y = H - h * (j + 0.5),
            vx = (r.u[k] / peak) * w * skip,
            vy = (-r.v[k] / peak) * h * skip
          b.beginPath()
          b.moveTo(x, y)
          b.lineTo(x + vx, y + vy)
          b.lineTo(x + 0.68 * vx + 0.2 * vy, y + 0.68 * vy - 0.2 * vx)
          b.moveTo(x + vx, y + vy)
          b.lineTo(x + 0.68 * vx - 0.2 * vy, y + 0.68 * vy + 0.2 * vx)
          b.stroke()
        }
    }
    if (paths)
      for (const path of paths) {
        b.lineWidth = 1.8
        b.strokeStyle = '#ffffffaa'
        b.beginPath()
        path.forEach(([x, y], i) => {
          if (i) b.lineTo(x * w, H - y * h)
          else b.moveTo(x * w, H - y * h)
        })
        b.stroke()
      }
    let frame = 0
    function paint(time: number) {
      ctx.drawImage(cache, 0, 0)
      if (paths && overlay === 'Streamlines') {
        ctx.fillStyle = '#fff'
        for (const p of paths)
          if (p.length > 1) {
            const [x, y] = p[Math.floor(time / 25) % p.length]
            ctx.beginPath()
            ctx.arc(x * w, H - y * h, 3, 0, Math.PI * 2)
            ctx.fill()
          }
        frame = requestAnimationFrame(paint)
      }
    }
    paint(0)
    return () => cancelAnimationFrame(frame)
  }, [c, result, field, overlay, mesh, seed, grid])
  return (
    <>
      <div className="fTools">
        <select aria-label="Field" value={field} onChange={(e) => F(e.target.value as keyof Field)}>
          {Object.entries(fields).map(([k, label]) => (
            <option key={k} value={k} disabled={!!r && !r[k as keyof Field].length}>
              {label}
            </option>
          ))}
        </select>
        <select value={overlay} onChange={(e) => O(e.target.value)}>
          {['Streamlines', 'Vectors', 'Paths', 'Off'].map((v, i) => (
            <option key={v} disabled={i === 2 && !result?.paths.some((a) => a.length > 1)} value={v}>
              {t(v, ['유선', '벡터', '유적선', '끄기'][i])}
            </option>
          ))}
        </select>
        <button className={mesh ? 'active' : ''} onClick={() => M(!mesh)}>
          {t('Grid', '격자')}
        </button>
        <label>
          x₀{' '}
          <input
            type="range"
            min=".01"
            max=".97"
            step=".01"
            value={seed}
            onChange={(e) => S(+e.target.value)}
          />
        </label>
      </div>
      <canvas
        ref={ref}
        style={{ width: '100%', maxHeight: '54vh', cursor: 'crosshair' }}
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect(),
            k =
              Math.floor((nx * (e.clientX - b.left)) / b.width) +
              nx * Math.floor((ny * (b.bottom - e.clientY)) / b.height)
          if (r?.mask[k]) pick(k)
        }}
      />
      <div className="fTools">
        {a?.length && field !== 'mask' ? (
          <>
            {fields[field]} · {fmt(lo)}
            <i
              style={{
                flex: 1,
                height: 7,
                background:
                  lo === hi ? '#3adb66' : 'linear-gradient(90deg,#2039df,cyan,#39d636,yellow,#f43521)',
              }}
            />
            {fmt(hi)}
          </>
        ) : null}
      </div>
      <small>
        {nx} × {ny} ·{' '}
        {profile(c.example)
          ? t('Developed profile · axial display stretched', '발달 유동 단면 · 축 방향 확대')
          : t('2D · display fitted to panel', '2차원 · 패널 크기에 맞춤')}{' '}
        · {t('Click a fluid cell', '유체 셀 선택')}
      </small>
      {overlay === 'Streamlines' && (
        <p>
          {t(
            'Markers show direction along instantaneous streamlines, not travel time.',
            '표식은 순간 유선 방향을 나타냅니다. 이동 시간을 의미하지 않습니다.',
          )}
        </p>
      )}
    </>
  )
}
