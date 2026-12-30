import type { Issue, Settings } from '../../core/electrothermal/model'
import type { Translate } from '../../i18n'

const errors: Record<Issue, [string, string]> = {
  INPUT: [
    'Input outside the supported range. Check the values and units.',
    '입력 범위를 벗어났습니다. 값과 단위를 확인하세요.',
  ],
  GEOMETRY: [
    'Length must be 1–10 widths, thickness ≤ ¼ width, opening < width.',
    '길이는 폭의 1~10배, 두께는 폭의 ¼ 이하이며 개구 치수는 폭보다 작아야 합니다.',
  ],
  RESOLUTION: [
    'The grid cannot resolve this feature. Refine the grid or change the opening.',
    '형상을 표현하기에 격자가 부족합니다. 해상도나 개구 치수를 조정하세요.',
  ],
  COOLING: [
    'Provide face convection or cool the terminals.',
    '대류계수를 높이거나 단자 온도를 고정하세요.',
  ],
  TEMPERATURE: [
    'Outside −50 to 200 °C or nonpositive resistivity. Check drive, cooling and material.',
    '−50~200 °C 범위 이탈 또는 비저항이 0 이하입니다. 부하·냉각·재료를 확인하세요.',
  ],
  PIVOT: [
    'Matrix factorization failed. Check material and geometry.',
    '행렬 분해에 실패했습니다. 물성과 치수를 확인하세요.',
  ],
  BALANCE: [
    'Current or power balance failed. No field accepted.',
    '전류 또는 전력 수지 검증에 실패했습니다.',
  ],
  CONVERGENCE: [
    'Did not converge in 80 iterations. Reduce loading or improve cooling.',
    '80회 반복 후에도 수렴하지 않았습니다. 부하를 낮추거나 냉각을 늘리세요.',
  ],
  TIMEOUT: ['Stopped after 30 s. Try a coarser grid.', '30초 후 중단했습니다. 격자 수를 줄여 보세요.'],
  WORKER: ['Worker failed. Run the analysis again.', '계산 작업에 실패했습니다. 다시 실행하세요.'],
  IMPORT: [
    'Choose a valid BARA electrothermal v1 JSON file up to 4 MB.',
    '4 MB 이하의 올바른 BARA 전기·열 v1 JSON 파일을 선택하세요.',
  ],
}
export const explain = (issue: Issue, t: Translate) => t(...errors[issue])
export const name = (s: Settings['shape'], t: Translate) =>
  s === 'hole' ? t('Hole', '원공판') : s === 'neck' ? t('Neck', '축소판') : t('Strip', '직선판')
export function fmt(x: number, d = 2) {
  if (!Number.isFinite(x)) return '—'
  if (Math.abs(x) >= 1e5 || (x !== 0 && Math.abs(x) < 10 ** -d)) return x.toExponential(2)
  return x.toFixed(d)
}
export const fields = ['T', 'J', 'phi', 'q'] as const
export type Field = (typeof fields)[number]
export const labels = (t: Translate) => ({
  T: { label: t('Temperature', '온도'), unit: '°C', scale: 1 },
  J: { label: t('Current density', '전류밀도'), unit: 'A/mm²', scale: 1e-6 },
  phi: { label: t('Potential', '전위'), unit: 'mV', scale: 1000 },
  q: { label: t('Heat source', '발열률'), unit: 'MW/m³', scale: 1e-6 },
})
