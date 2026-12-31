import type { Model } from '../../core/dynamics/model'
import type { Signal } from '../../core/dynamics/signals'
import type { Comparison } from '../../core/dynamics/validation'
import type { Translate } from '../../i18n'

const escapeHTML = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const num = (x: number | null) => (x === null ? '—' : Number(x.toPrecision(6)).toString())
export function htmlReport(title: string, c: Model, d: Comparison, s: Signal, t: Translate) {
  const v = c.validation
  const rows = [
    [t('Project', '프로젝트'), title],
    [
      t('Reference', '기준 자료'),
      v.useCsv ? t('Imported CSV', '불러온 CSV') : t('Pinned simulation', '고정 계산값'),
    ],
    ...(s.instrument
      ? [
          [
            t('CSV conversion', 'CSV 변환'),
            [
              s.instrument.file,
              s.instrument.time + ' (' + s.instrument.clock + ')',
              s.instrument.axis + ' (' + s.instrument.unit + ')',
              '(x − ' + s.instrument.zero + ') × ' + s.instrument.scale,
            ].join(' · '),
          ],
        ]
      : []),
    ...(v.useCsv && c.signal.processing
      ? [
          [
            t('Low pass', '저역통과'),
            'Blackman FIR · ' +
              c.signal.processing.cutoff +
              ' Hz · ' +
              c.signal.record?.rate +
              ' → ' +
              s.rate +
              ' Hz',
          ],
        ]
      : []),
    [t('Sensor', '센서'), 'm' + (c.sensor + 1)],
    [t('Rate · model / reference', '표본율 · 모델 / 기준'), c.rate + ' / ' + num(s.rate) + ' Hz'],
    [t('First reference time', '기준 첫 시각'), num(s.start) + ' s'],
    [t('Lag', '지연'), num(v.lag) + ' ms'],
    [t('Overlap', '공통 구간'), num(d.time[0]) + ' – ' + num(d.time.at(-1)!) + ' s · N = ' + d.n],
    ['RMSE', num(d.rmse) + ' m/s²'],
    [
      t('User target', '사용자 목표'),
      num(v.goal) +
        ' m/s² · ' +
        (d.rmse <= v.goal ? t('Within target', '목표 이내') : t('Above target', '목표 초과')),
    ],
    [t('Bias', '평균 편차'), num(d.bias) + ' m/s²'],
    [t('Maximum absolute error', '최대 절대 오차'), num(d.max) + ' m/s²'],
    ['RMSE / RMS', num(d.normalized)],
    [t('Correlation', '상관계수'), num(d.correlation)],
  ]
  const high = Math.max(...d.model, ...d.record),
    low = Math.min(...d.model, ...d.record)
  function line(values: number[], color: string) {
    return (
      '<polyline stroke="' +
      color +
      '" stroke-width="1.5" fill="none" points="' +
      values
        .map(
          (a, i) =>
            (50 + (800 * i) / (values.length - 1)).toFixed(2) +
            ',' +
            (20 + (180 * (high - a)) / (high - low || 1)).toFixed(2),
        )
        .join(' ') +
      '"/>'
    )
  }
  const settings = { ...c, signal: { ...c.signal, record: undefined } }
  return (
    '<!doctype html><html lang="' +
    t('en', 'ko') +
    '"><meta charset="utf-8"><title>BARA SIM · ' +
    escapeHTML(title) +
    '</title><style>body{font:14px system-ui;color:#19324c;max-width:960px;margin:3em auto;padding:0 2em}h1{font-size:22px}table{width:100%;border-collapse:collapse}th,td{padding:5px;border-bottom:1px solid #cad7e1;text-align:left;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere}svg{width:100%}h2{break-before:page}</style><h1>BARA SIM · ' +
    t('Response comparison', '응답 비교') +
    '</h1><table>' +
    rows
      .map(([k, v]) => '<tr><th>' + escapeHTML(k) + '</th><td>' + escapeHTML(v) + '</td></tr>')
      .join('') +
    '</table><p>' +
    t('Blue · model / orange · reference', '파랑 · 모델 / 주황 · 기준') +
    ' · ' +
    num(low) +
    ' … ' +
    num(high) +
    ' m/s²</p><svg viewBox="0 0 900 235"><path stroke="#afc5d2" fill="none" d="M50 14V206H850"/>' +
    line(d.model, '#1473a5') +
    line(d.record, '#e58218') +
    '<text x="50" y="225">' +
    num(d.time[0]) +
    ' s</text><text x="850" y="225" text-anchor="end">' +
    num(d.time.at(-1)!) +
    ' s</text></svg><p>' +
    t(
      'Relative times. Residual = model(t) − interpolated reference(t + lag). User-defined target for comparison only.',
      '첫 표본 기준 상대 시간입니다. 잔차 = 모델(t) − 선형 보간 기준(t + 지연). 사용자 목표는 비교용입니다.',
    ) +
    '</p><h2>' +
    t('Model settings', '모델 설정') +
    '</h2><pre>' +
    escapeHTML(JSON.stringify(settings, null, 2)) +
    '</pre></html>'
  )
}
