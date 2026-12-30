import type { Project } from '../../core/project/model'
import { assess, props, type SafetyEngine } from './engine'

import { hazards, has } from './catalog'
export const reports = [
  'Hazard identification',
  'Risk assessment',
  'Inspection',
  'Job safety analysis',
  'Corrective action',
  'Training progress',
  'Virtual incident analysis',
]
export const disclaimer =
  'Virtual training only · 교육용 가상 시뮬레이션. 실제 인증·이수증·현장 안전 판정에 사용할 수 없습니다.'
export function report(p: Project, engine?: SafetyEngine) {
  const t = p.training
  return {
    title: t.report || reports[0],
    project: p.name,
    date: new Date().toISOString(),
    scope: disclaimer,
    limitations:
      'Scenario triggers, user ratings, simplified geometry and routes. No legal compliance or exposure determination.',
    scores: assess(p),
    training: t,
    equipment: p.objects.map((o) => ({ id: o.id, name: o.name, position: o.position, kind: o.kind })),
    risks: props(p)
      .filter((a) => has(hazards, a.kind))
      .map((a) => ({ id: a.id, name: a.name, ...a.safety })),
    events: engine?.events,
    live: engine?.sample(p),
  }
}
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export function printable(r: ReturnType<typeof report>, image: string) {
  return (
    '<!doctype html><meta charset="utf-8"><title>BARA SIM · Training</title><style>body{font:14px system-ui;margin:5%;color:#183253}img{max-width:100%}pre{white-space:pre-wrap;overflow-wrap:anywhere}section{break-inside:avoid;border-top:1px solid #9ab} @media print{button{display:none}}</style><button onclick="window.print()">Print</button><h1>' +
    escape(r.title) +
    '</h1><p>' +
    escape(r.project) +
    ' · ' +
    r.date +
    '</p><strong>' +
    r.scope +
    '</strong><p>' +
    r.limitations +
    '</p>' +
    (image.startsWith('data:image/jpeg;base64,') ? '<img alt="3D" src="' + image + '">' : '') +
    Object.entries(r)
      .slice(5)
      .map(
        ([k, v]) =>
          '<section><h2>' +
          k +
          '</h2><pre>' +
          escape(JSON.stringify(v ?? [], null, 2)) +
          '</pre></section>',
      )
      .join('')
  )
}
export function csv(r: ReturnType<typeof report>) {
  const rows: string[][] = [['Field', 'Value']]
  function walk(key: string, v: unknown) {
    if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(key ? key + '.' + k : k, x)
    else rows.push([key, String(v ?? '')])
  }
  walk('', r)
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row.map((v) => '"' + (/^[\s=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"').join(','),
      )
      .join('\r\n')
  )
}
export function exportReport(
  download: (name: string, data: string) => void,
  p: Project,
  e: SafetyEngine | undefined,
  extension: string,
  image: string,
) {
  const r = report(p, e)
  download(
    'BARA-training.' + extension,
    extension === 'html'
      ? printable(r, image)
      : extension === 'csv'
        ? csv(r)
        : JSON.stringify({ ...r, image }, null, 2),
  )
}
