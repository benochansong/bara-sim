import { type Result, type Study, type Values, bi, run, inputsFor, ensure } from './model'
import { trialColumns } from './cases/49'
import { duty } from './cases/37'
type Review = NonNullable<Result['review']>
const format = 'bara.plant'
export function archive(study: Study, values: Values, r: Result) {
  const info = r.review!
  return JSON.stringify({
    format,
    version: 1,
    inputs: inputsFor(study, values),
    units: Object.fromEntries(study.fields.map(([key, , u]) => [key, u])),
    results: { columns: r.columns, rows: r.rows, metrics: r.metrics },
    trials: { columns: trialColumns, rows: info.rows },
    assessment: { median: info.median, upper: info.upper, frequency: info.frequency, wins: info.wins },
    operatingPoint: duty(info.nominal.site.p),
    nominal: info.nominal,
  })
}
export function restore(study: Study, text: string) {
  ensure(text.length <= 1000000, 'SIZE')
  const o = JSON.parse(text)
  ensure(o?.format === format && o.version === 1 && o.inputs && o.units, 'VERSION')
  ensure(
    Object.keys(o.inputs).length === study.fields.length &&
      Object.keys(o.units).length === study.fields.length,
    'SCHEMA',
  )
  for (const [key, , unit] of study.fields)
    ensure(o.units[key] === unit && Number.isFinite(o.inputs[key]), 'UNITS')
  const p = inputsFor(study, o.inputs)
  run(study, p)
  return p
}
export function labelFor(review: Review) {
  const n = review.nominal
  return n.scheduled
    ? 'Grid plan selected|격자 계획 선택'
    : !n.feasible
      ? 'No reachable grid path · original control|도달 가능한 격자 경로 없음 · 기존 제어'
      : 'No lower score · original control|개선 없음 · 기존 제어'
}
export function ledger(review: Review): [string, string, number, number][] {
  const { before: b, after: a } = review.nominal
  return [
    ['Energy bill|전력량 요금', 'KRW', b.cost, a.cost],
    ['Unmet heat|미공급 열량', 'kWh', b.unmet, a.unmet],
    ['Storage debit|저장 감소', 'kWh', b.debit, a.debit],
    ['Peak hourly mean|최대 시간평균 전력', 'kW', b.peak, a.peak],
    ['Emissions|배출량', 'kgCO₂e', b.emissions, a.emissions],
    ['Score incl. penalties|벌점 포함 평가비용', 'KRW', b.score, a.score],
  ]
}
export function variations(review: Review): [string, number, string][] {
  return [
    ['Median score|평가비용 중앙값', review.median, 'KRW'],
    ['P95 score|평가비용 95백분위', review.upper, 'KRW'],
    ['Any shortfall|미공급 발생', review.frequency, '%'],
    ['Improved score|평가비용 개선', review.wins, '%'],
  ]
}
const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export function documentHTML(study: Study, values: Values, r: Result, ko: boolean, title: string) {
  const t = (s: string) => bi(s, ko),
    a = r.review!,
    p = inputsFor(study, values),
    n = a.nominal
  const table = (head: string[], rows: (string | number)[][]) =>
    '<table><thead><tr>' +
    head.map((s) => '<th>' + esc(s) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (row) =>
          '<tr>' +
          row
            .map(
              (s) =>
                '<td>' +
                (typeof s === 'number'
                  ? Number(s.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 6 })
                  : esc(s)) +
                '</td>',
            )
            .join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  const list = (entries: [string, number, string][]) =>
    table(
      [t('Metric|지표'), t('Value|값'), t('Unit|단위')],
      entries.map(([key, v, u]) => [t(key), v, u]),
    )
  const heading = (label: string) => '<h2>' + esc(t(label)) + '</h2>'
  const peak = Math.max(...r.rows.map((row) => row[2]), 0.0001)
  const bars = r.rows
    .map((row) => {
      const x = 24 + (row[0] - 1) * 32,
        del = (144 * row[1]) / peak,
        request = (144 * row[2]) / peak
      return (
        '<rect x="' +
        x +
        '" y="' +
        (158 - request) +
        '" width="23" height="' +
        request +
        '" fill="#eb902e"/><rect x="' +
        x +
        '" y="' +
        (158 - del) +
        '" width="23" height="' +
        del +
        '" fill="#007c87"/><text x="' +
        (x + 11) +
        '" y="178" text-anchor="middle">' +
        row[0] +
        '</text>'
      )
    })
    .join('')
  return (
    '<!doctype html><html lang="' +
    (ko ? 'ko' : 'en') +
    '"><meta charset="utf-8"><title>BARA SIM · ' +
    esc(title) +
    '</title><style>body{max-width:950px;margin:36px auto;font:14px system-ui;color:#152b45;padding:0 20px}h1{color:#086878}h2{margin:24px 0 6px;font-size:18px;break-after:avoid}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:6px 4px;text-align:right;border-bottom:1px solid #bccbd8}th{color:#046376}td:first-child,th:first-child{text-align:left}svg{width:100%}tr{break-inside:avoid}.page{break-before:page}p{line-height:1.6}</style><body><h1>BARA SIM · ' +
    t(study.name) +
    '</h1><p>' +
    esc(title) +
    ' / ' +
    t(labelFor(a)) +
    '</p>' +
    list([
      ...r.metrics,
      [t('Pump head|펌프 양정'), duty(p).h, 'm'],
      [t('Initial storage|초기 저장량'), n.site.initial, 'kWh'],
    ]) +
    heading('Nominal day|명목 운전일') +
    table(
      [t('Metric|지표'), t('Unit|단위'), t('Baseline|기준'), t('Selected|선택'), t('Change|변화')],
      ledger(a).map(([key, u, b, x]) => [t(key), u, b, x, x - b]),
    ) +
    heading('200 hypothetical days|변동 조건 200일') +
    list(variations(a)) +
    '<p>' +
    t(
      'Fixed nominal commands when selected. Uniform daily perturbations with a fixed seed. Scores include shortfall and storage penalties. Illustrative conditions only.|격자 계획 선택 시 명목 출력을 고정합니다. 고정 시드의 균등분포 일별 변동입니다. 평가비용에는 미공급열과 저장 감소의 벌점이 포함됩니다. 교육용 가정입니다.',
    ) +
    '</p>' +
    '<div class="page"></div>' +
    heading('Hourly thermal delivery|시간별 열공급') +
    '<svg viewBox="0 0 810 190">' +
    bars +
    '</svg><p>' +
    t(
      'Teal = delivered / orange = unmet · hour ending|청록 = 공급 / 주황 = 미공급 · 시간 구간의 종료 시각',
    ) +
    '</p>' +
    table(
      r.columns.slice(0, 6).map(([key, u]) => t(key) + ' (' + u + ')'),
      r.rows.map((row) => row.slice(0, 6)),
    ) +
    '<div class="page"></div>' +
    heading('Input conditions|입력 조건') +
    table(
      [t('Input|입력'), t('Value|값'), t('Unit|단위')],
      study.fields.map(([key, name, u]) => [t(name), p[key], u]),
    ) +
    '<p>' +
    t(
      'Hourly average, fixed efficiency, illustrative tariffs, no certification. The plan uses a finite storage grid.|시간 평균, 고정 효율과 가상 단가, 유한한 저장량 격자를 사용합니다. 실설비 인증용이 아닙니다.',
    ) +
    '</p></body></html>'
  )
}
