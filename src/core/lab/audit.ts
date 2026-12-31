import { z } from 'zod'
import { type Study, type Result, type Values, bi, inputsFor, ensure, run } from './model'
import { type Sources, curve, meter, demoMeter, example, header, meterHeader } from './sources'

const origin = z.enum(['example', 'import'])
const file = z.object({
  format: z.literal('bara.site'),
  version: z.literal(1),
  curveOrigin: origin,
  meterOrigin: origin,
  curveHeader: z.literal(header),
  meterHeader: z.literal(meterHeader),
  curve,
  meter,
  inputs: z.record(z.string(), z.number()),
  units: z.record(z.string(), z.string()),
})
export function saveAudit(study: Study, values: Values, data: Sources, r: Result) {
  return JSON.stringify(
    {
      format: 'bara.site',
      version: 1,
      curveOrigin: data.curve ? 'import' : 'example',
      meterOrigin: data.meter ? 'import' : 'example',
      curveHeader: header,
      meterHeader,
      curve: data.curve ?? example,
      meter: data.meter ?? demoMeter,
      units: Object.fromEntries(study.fields.map(([k, , u]) => [k, u])),
      inputs: inputsFor(study, values),
      result: { metrics: r.metrics, columns: r.columns, rows: r.rows, summary: r.audit },
    },
    null,
    2,
  )
}
export function loadAudit(study: Study, raw: string) {
  ensure(raw.length <= 1000000, 'size')
  const f = file.parse(JSON.parse(raw))
  ensure(
    Object.keys(f.units).length === study.fields.length &&
      Object.keys(f.inputs).length === study.fields.length,
    'length',
  )
  for (const [k, , unit] of study.fields)
    ensure(f.units[k] === unit && Number.isFinite(f.inputs[k]), 'inputs')
  const sources: Sources = {}
  if (f.curveOrigin === 'import') sources.curve = f.curve
  else ensure(JSON.stringify(f.curve) === JSON.stringify(example), 'example')
  if (f.meterOrigin === 'import') sources.meter = f.meter
  else ensure(JSON.stringify(f.meter) === JSON.stringify(demoMeter), 'example')
  const values = inputsFor(study, f.inputs)
  run(study, values, sources)
  return { values, sources }
}
export const holdoutNote =
  'Candidate only · 18 fitting hours and 6 held out from the same day. Error flag above absolute plus relative tolerance.|보정 후보는 미적용 상태입니다. 같은 날 18시간으로 추정하고 6시간으로 검증합니다. 오차가 절대·상대 허용치의 합을 넘으면 표시합니다.'
export function auditHTML(study: Study, values: Values, r: Result, ko: boolean, title: string) {
  const a = r.audit!,
    t = (s: string) => bi(s, ko),
    p = inputsFor(study, values)
  const esc = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const n = (v: number) => Number(v.toPrecision(6)).toString()
  const table = (head: string[], rows: (string | number)[][]) =>
    '<div class="scroll"><table><thead><tr>' +
    head.map((s) => '<th>' + esc(s) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (row) =>
          '<tr>' +
          row.map((v) => '<td>' + (typeof v === 'string' ? esc(v) : n(v)) + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  const metric = t('Indicator|지표'),
    unit = t('Unit|단위'),
    input = t('Value|값'),
    model = t('Model|모델'),
    record = t('Replay|기록 재생')
  const peak = Math.max(1, ...r.rows.map((row) => Math.max(row[1], row[2])))
  const bars = r.rows
    .map(
      ([hour, x, y, , , flag, off]) =>
        '<div class="hour' +
        (off ? ' off' : '') +
        '"><i style="height:' +
        (90 * x) / peak +
        'px"></i><b style="height:' +
        (90 * y) / peak +
        'px"></b><small>' +
        hour +
        (flag ? '*' : '') +
        '</small></div>',
    )
    .join('')
  const hr = t('Hour ending|종료 시각')
  const section = (indices: number[]) =>
    table(
      [hr, ...indices.map((i) => t(r.columns[i][0]) + ' (' + r.columns[i][1] + ')')],
      r.rows.map((row) => [row[0], ...indices.map((i) => row[i])]),
    )
  return `<!doctype html><html lang="${ko ? 'ko' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BARA SIM · ${esc(t(study.name))}</title>
<style>*{box-sizing:border-box}body{background:#eef3f7;color:#18334d;font:14px/1.6 system-ui;margin:auto;max-width:1024px;padding:20px}header{background:#10243b;color:#eaf5ff;padding:22px;border-radius:12px}header b{color:#63d7cf;letter-spacing:2px}h1{margin:6px 0;overflow-wrap:anywhere}h2{font-size:19px;margin:24px 0 7px}.scroll{overflow:auto}table{background:white;width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:6px 10px;border-bottom:1px solid #e1e9ef}td:first-child,th:first-child{text-align:left}th{background:#d8e7f2;font-size:12px}.chart{display:flex;gap:3px;min-width:620px;padding:10px 4px 26px;background:white}.hour{flex:1;height:98px;position:relative;display:flex;align-items:end;justify-content:center;gap:2px}.off{background:#ffebd6}.hour i,.hour b{display:block;width:35%;background:#098d82}.hour b{background:#427bc1}small{position:absolute;bottom:-22px}@media print{body{padding:0;background:white;font-size:10px}h2{break-after:avoid}tr{break-inside:avoid}td,th{padding:3px}.scroll{overflow:visible}*{print-color-adjust:exact}}</style>
<header><b>BARA SIM / 75</b><h1>${esc(t(study.name))}</h1>${esc(title)} · ${t(a.source)}</header>
<p>${t(study.note)}</p>
${table(
  [metric, input, unit],
  r.metrics.map(([k, v, u]) => [t(k), v, u]),
)}
<h2>${t('Demand · kW|전력 수요 · kW')}</h2>
<div class="scroll"><div class="chart">${bars}</div></div><p>${t('Teal = record, blue = model, shading = outage, * = flagged hour ending|녹색은 기록, 파란색은 모델, 음영은 정전, *는 허용치 초과 종료 시각입니다.')}</p>
<h2>${t('Day comparison|하루 운전 비교')}</h2>${table(
    [metric, unit, model, record],
    a.ledger.map(([k, u, x, y]) => [t(k), u, x, y]),
  )}
<h2>${t('Calibration check|보정 검증')}</h2><p>${t(holdoutNote)}</p>${table(
    [metric, unit, input],
    a.checks.map(([k, u, x]) => [t(k), u, x]),
  )}
<h2>${t('Hourly inputs|시간별 입력')}</h2>${section([1, 2, 3, 4, 5, 6])}
<h2>${t('Simulated results|모의 운전 결과')}</h2>${section([7, 8, 9, 10, 11, 12])}
<h2>${t('Parameters|입력 조건')}</h2>${table(
    [metric, unit, input],
    study.fields.map(([k, label, u]) => [t(label), u, p[k]]),
  )}</html>`
}
