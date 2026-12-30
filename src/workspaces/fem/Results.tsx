import { useState } from 'react'
import { download } from '../../core/project/actions'
import type { Report } from '../../core/fem/studies'
import { type Config, type Mesh, dofs, names, koNames } from '../../core/fem/model'
import { useT, useEditor } from '../../stores/editor'
import { fmt, type Pick } from './Viewport'
import { Data, Chart } from '../../components/Readings'
export { Data }
export function Results({
  report,
  c,
  m,
  pick,
  select,
}: {
  report: Report
  c: Config
  m: Mesh
  pick: Pick
  select: (v: Pick) => void
}) {
  const { solution: r, calculator, dynamics, scan } = report,
    t = useT(),
    project = useEditor((s) => s.project.name),
    d = dofs[m.kind],
    [graph, G] = useState('u')
  const assumptions = t(
    'Educational model. Small-displacement isotropic elasticity. SI. Yield ratio excludes fatigue, instability, joints and defects. Independent review required.',
    '교육용 소변형 등방성 선형탄성 모델입니다. 항복비는 피로·좌굴·접합·결함을 반영하지 않습니다. 별도 검증이 필요합니다.',
  )
  const config = { ...c, archive: undefined },
    data = {
      project,
      model: names[c.example],
      version: 'BARA FEM 1.0',
      assumptions,
      config,
      mesh: m,
      report,
    }
  const node = (i: number) => ({
    xyz: m.nodes[i],
    u: r?.u.slice(i * d, i * d + d),
    reaction: r?.reactions.slice(i * d, i * d + d),
    load: r?.F.slice(i * d, i * d + d),
  })
  function print() {
    const escape = (s: string) =>
      s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    const sections = {
      Project: { project, model: names[c.example], version: data.version, assumptions },
      Configuration: config,
      Mesh: m,
      Results: report,
    }
    download(
      'BARA-FEM.html',
      '<!doctype html><meta charset="UTF-8"><title>BARA FEM</title><style>body{font:14px system-ui;color:#132e45;margin:5%}pre{white-space:pre-wrap;overflow-wrap:anywhere}h2{break-after:avoid}</style><h1>BARA SIM · FEM</h1>' +
        Object.entries(sections)
          .map(([k, v]) => '<h2>' + k + '</h2><pre>' + escape(JSON.stringify(v, null, 2)) + '</pre>')
          .join(''),
    )
  }
  const csv = () =>
    download(
      'FEM.csv',
      r
        ? [
            'node,x,y,z,displacement_m,u1,u2,u3,R1,R2,R3',
            ...m.nodes.map((p, i) =>
              [
                i,
                ...p,
                r.displacement[i],
                ...[0, 1, 2].map((j) => node(i).u?.[j]),
                ...[0, 1, 2].map((j) => node(i).reaction?.[j]),
              ].join(','),
            ),
            '',
            'element,vm_Pa,energy_J,axial_N,moment_Nm,Sxx,Syy,Szz,Txy,Tyz,Tzx',
            ...r.elements.map((e, i) => [i, e.vm, e.energy, e.axial, e.moment, ...e.stress].join(',')),
          ].join('\n')
        : dynamics
          ? ['t,u,v,a', ...dynamics.points.map((a) => a.join(','))].join('\n')
          : Object.entries(calculator)
              .map((a) => a.join(','))
              .join('\n'),
    )
  return (
    <>
      <div className="fTools">
        <button onClick={() => download('FEM.json', JSON.stringify(data))}>JSON</button>
        <button onClick={csv}>CSV</button>
        <button onClick={print}>{t('Print HTML', '인쇄용 HTML')}</button>
      </div>
      <p>
        {t(names[c.example], koNames[c.example])} · {t('Educational approximation', '교육용 근사')}
      </p>
      {r && (
        <>
          <Data
            data={{
              'max |u| · m': r.maxDisplacement,
              'max VM · Pa': r.maxStress,
              'mass · kg': r.mass,
              'U · J': r.energy,
              'ΔE · J': r.energyError,
              'ΣF · N': r.force,
              'ΣM · Nm': r.moment,
              residual: r.residual,
              'CSR bytes': r.bytes,
              solver: r.method,
              ms: r.ms,
            }}
          />
          <div className="fTools">
            <button onClick={() => select({ node: true, index: r.tip })}>Max u</button>
            <button onClick={() => select({ node: false, index: r.critical })}>Max σ</button>
          </div>
          <h3>
            {pick.node ? t('Node', '절점') : t('Element', '요소')} #{pick.index}
          </h3>
          <Data data={pick.node ? node(pick.index) : (r.elements[pick.index] ?? {})} />
          <select value={graph} onChange={(e) => G(e.target.value)}>
            <option value="u">Node · |u| m</option>
            <option value="vm">Element · VM Pa</option>
            <option value="history">Iteration · residual</option>
            <option value="modes">Mode · Hz</option>
          </select>
          {graph === 'u' ? (
            <Chart rows={r.displacement.map((u, i) => [i, u])} />
          ) : graph === 'vm' ? (
            <Chart rows={r.elements.map((e, i) => [i, e.vm])} />
          ) : graph === 'history' && r.history.length ? (
            <Chart rows={r.history.map((x, i) => [i, x])} />
          ) : graph === 'modes' && r.modes.length ? (
            <Chart rows={r.modes.map((x, i) => [i + 1, x.hz])} />
          ) : (
            <p>—</p>
          )}
        </>
      )}
      {dynamics && (
        <>
          <Data
            data={{
              'ω rad/s': dynamics.omega,
              Hz: dynamics.hz,
              'amplitude m': dynamics.amplitude ?? 'Resonance',
              phase: dynamics.phase,
            }}
          />
          <Chart rows={dynamics.points} />
        </>
      )}
      {scan && (
        <>
          <h3>{t('Design study', '설계 비교')}</h3>
          <Data data={{ 'Best sampled A': scan.best }} />
          <Chart rows={scan.samples.map((s) => [s.x, s.error ?? s.u])} />
          {scan.samples.map((s, i) => (
            <details key={i}>
              <summary>
                {fmt(s.x)} · {fmt(s.error ?? s.u)} m
              </summary>
              <Data data={s} />
            </details>
          ))}
        </>
      )}
      <details open={!r && !dynamics}>
        <summary>{t('Independent textbook formulas', '독립 공식 계산')}</summary>
        <p>
          {t(
            'Separate ideal cases using the entered dimensions. Uniform bar, slender beam, solid circular shaft, elastic column.',
            '입력 치수를 이용한 개별 이상화 사례입니다. 균일 봉, 세장보, 중실 원형축, 탄성 기둥에 적용합니다.',
          )}
        </p>
        <Data data={calculator} />
      </details>
      <p>{assumptions}</p>
    </>
  )
}
