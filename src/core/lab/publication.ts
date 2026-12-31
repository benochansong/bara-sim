import { type Study, type Values, type ReportTable, type Result, bi, inputsFor } from './model'
import type { Sources } from './sources'

export const provenance = (s: Sources, ko: boolean) =>
  [
    bi(s.intervals ? 'Imported series|외부 시계열' : 'Synthetic series|가상 시계열', ko),
    bi(s.curve ? 'Imported pump curve|외부 펌프 곡선' : 'Example pump curve|예제 펌프 곡선', ko),
  ].join(' · ')
export const precision = (v: number) =>
  v === 0
    ? '0'
    : Math.abs(v) < 0.0001
      ? v.toExponential(2)
      : Number(v.toFixed(4)).toLocaleString('en-US', { maximumFractionDigits: 4 })
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export function html(study: Study, values: Values, r: Result, s: Sources, ko: boolean, title: string) {
  const t = (label: string) => escape(bi(label, ko)),
    p = inputsFor(study, values),
    scene = r.scene!
  const table = ({ title, headers, rows }: ReportTable) =>
    '<section><h2>' +
    t(title) +
    '</h2>' +
    (rows.length
      ? '<div class="scroll"><table><thead><tr>' +
        headers.map((k) => '<th>' + t(k) + '</th>').join('') +
        '</tr></thead><tbody>' +
        rows
          .map(
            (row) =>
              '<tr>' +
              row.map((v) => '<td>' + (typeof v === 'number' ? precision(v) : t(v)) + '</td>').join('') +
              '</tr>',
          )
          .join('') +
        '</tbody></table></div>'
      : '<p>' + t('No events|발생 구간 없음') + '</p>') +
    '</section>'
  const checks: ReportTable = {
    title: 'Study targets|사용자 설정 목표',
    headers: [
      'Indicator|지표',
      'Unit|단위',
      'Value|계산값',
      'Limit|기준',
      'First over · min|첫 초과 · 분',
      'Status|상태',
    ],
    rows: r.checks!.map((c) => [
      c.label,
      c.unit,
      c.actual,
      c.limit,
      c.first || '—',
      c.pass ? 'Met|충족' : 'Over|초과',
    ]),
  }
  const cards = r.metrics
    .map(
      ([k, v, u]) =>
        '<div>' + t(k) + '<b>' + precision(v) + ' <small>' + (u === '1' ? '' : u) + '</small></b></div>',
    )
    .join('')
  const peak = Math.max(1, ...scene.map((x) => Math.max(x.requested, x.pv)))
  const dx = 840 / scene.length
  const graph = (color: string, read: (i: number) => number) =>
    '<polyline fill="none" stroke="' +
    color +
    '" stroke-width="1.6" points="' +
    scene
      .map((_, i) => (55 + dx * (i + 0.5)).toFixed(2) + ',' + (192 - (read(i) * 160) / peak).toFixed(2))
      .join(' ') +
    '"/>'
  const ticks = Array.from(
    { length: scene.length / 144 + 1 },
    (_, i) => '<text x="' + (55 + i * dx * 144) + '" y="213" text-anchor="middle">' + 12 * i + '</text>',
  ).join('')
  const chart = `<section><h2>${t('Electric operation|전력 운전')} · kW</h2><p><b style="color:#2159a2">● ${t('Requested|요청')}</b>　<b style="color:#08776d">● ${t('Solar|태양광')}</b>　<b style="color:#ae5d12">■ ${t('Outage|정전')}</b> · ${t('Elapsed time|경과 시간')} (h)</p>
<svg viewBox="0 0 920 222" role="img" aria-label="${t('Power history|전력 이력')}"><rect x="55" y="28" width="840" height="164" fill="#f1f6fa"/><rect x="${55 + (p.eventStart / 5) * dx}" y="28" width="${(p.eventLength / 5) * dx}" height="164" fill="#f9dab0"/>
${[0, 0.5, 1].map((u) => '<path d="M55 ' + (192 - 160 * u) + 'h840" stroke="#c7d5e1" stroke-dasharray="4 5"/><text x="51" y="' + (196 - 160 * u) + '" text-anchor="end">' + Number((peak * u).toPrecision(3)) + '</text>').join('')}
${ticks}${graph('#2159a2', (i) => scene[i].requested)}${graph('#08776d', (i) => scene[i].pv)}</svg></section>`
  const parameters = table({
    title: 'Inputs|입력 조건',
    headers: ['Parameter|변수', 'Unit|단위', 'Setting|설정값'],
    rows: study.fields.map(([k, label, u]) => [label, u, String(p[k])]),
  })
  return `<!doctype html><html lang="${ko ? 'ko' : 'en'}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BARA SIM · ${t(study.name)}</title><style>
*{box-sizing:border-box}body{margin:0 auto;padding:24px;max-width:1100px;background:#eff4f8;color:#193451;font:14px/1.55 system-ui;font-variant-numeric:tabular-nums}header,section,.cards>div{padding:18px 22px;border-radius:10px;background:white}header{background:#11283e;color:#f7fafc;overflow-wrap:anywhere}header b{color:#5cd3c0;letter-spacing:2px}h1{margin:8px 0}section,.cards{margin-top:14px}h2{font-size:17px;margin:0 0 12px}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.cards b{display:block;font-size:21px;color:#006e65}.cards small{font-size:12px}table{width:100%;border-collapse:collapse;font-size:13px}.scroll{overflow:auto}td,th{text-align:right;padding:6px 9px;border-bottom:1px solid #dde8ef}th{background:#e8f1f9}td:first-child,th:first-child{text-align:left}svg{width:100%;font-size:12px;fill:#375578}
@media(max-width:750px){body{padding:9px}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.cards>div,section{padding:11px;overflow-wrap:anywhere}h1{font-size:22px}}
@media print{*{print-color-adjust:exact}body{padding:0;background:white}section{padding:8px}tr,svg{break-inside:avoid}h2{break-after:avoid}.scroll{overflow:visible}table{font-size:10px}th,td{padding:4px}}
</style></head><body><header><b>BARA SIM　/　100</b><h1>${t(study.name)}</h1>${escape(title)} · ${provenance(s, ko)} · ${scene.length / 288} d · ${scene.length} × 5 min</header>
<div class="cards">${cards}</div><p>${t(study.note)}</p>${chart}${table(checks)}${r.tables!.map(table).join('')}
<p>${t('Input averages remain fixed in the step study. Residuals measure conservation, not field accuracy. Event times are minutes from the start. Use the JSON package to reproduce the inputs.|시간 간격을 세분할 때 입력 평균은 유지합니다. 수지 잔차는 보존 여부를 검사하며 현장 정확도를 나타내지 않습니다. 중단 시각은 시작부터 경과한 분입니다. 입력 복원에는 JSON 패키지를 사용하세요.')}</p>${parameters}</body></html>`
}
