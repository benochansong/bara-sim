import {
  Network,
  Sigma,
  Boxes,
  Wind,
  Thermometer,
  CircuitBoard,
  AudioLines,
  FlaskConical,
  Home,
  Box,
  Cog,
  Factory,
  Waves,
  Zap,
  Bot,
  Building2,
  ShieldCheck,
  Car,
  Plane,
  Leaf,
  ChartNoAxesCombined,
  Settings,
} from 'lucide-react'
export const icons = {
  home: Home,
  workspace: Box,
  mechanical: Cog,
  industrial: Factory,
  fluid: Waves,
  electrical: Zap,
  robotics: Bot,
  building: Building2,
  safety: ShieldCheck,
  transport: Car,
  aviation: Plane,
  energy: Leaf,
  multiphysics: Network,
  numerical: Sigma,
  fem: Boxes,
  cfd: Wind,
  thermal: Thermometer,
  electrothermal: CircuitBoard,
  dynamics: AudioLines,
  lab: FlaskConical,
  analytics: ChartNoAxesCombined,
  settings: Settings,
}
export type Page = keyof typeof icons
export const pages = Object.keys(icons) as Page[]
export const modules = pages.slice(2, 12)
export const colors = [
  '#43afff',
  '#ffa34a',
  '#23d5dc',
  '#ffce52',
  '#b092ff',
  '#5e98ff',
  '#52dfae',
  '#ff7986',
  '#70ceff',
  '#88d965',
]
export const names = [
  '홈',
  '작업공간',
  '기계공학',
  '산업설비',
  '유체역학',
  '전기 및 제어',
  '로봇 및 자동화',
  '건축설비',
  '산업안전',
  '교통',
  '항공 및 UAM',
  '에너지 시스템',
  '통합 다중물리',
  '수치해석',
  '유한요소해석',
  '전산유체역학',
  '열전달',
  '전기·열 연성',
  '진동 해석',
  '설비 해석실',
  '분석',
  '설정',
]
export const titles = [
  'Mechanical Engineering',
  'Industrial Systems',
  'Fluid Dynamics',
  'Electrical & Control',
  'Robotics & Automation',
  'Building Systems',
  'Industrial Safety',
  'Transportation',
  'Aviation & UAM',
  'Energy Systems',
]
export const descriptions = [
  ['Gears, drives and linkages', '기어, 구동계 및 링크 운동'],
  ['Equipment and production lines', '설비 및 생산라인 설계'],
  ['Flow and piping networks', '유동 및 배관 네트워크'],
  ['Circuits and control logic', '회로 및 제어 로직'],
  ['Motion and automation', '로봇 동작 및 자동화'],
  ['HVAC and building services', '공조 및 건축설비'],
  ['Hazards and safety training', '위험 분석 및 안전 교육'],
  ['Traffic and autonomous driving', '교통 및 자율주행'],
  ['Flight and air mobility', '비행 및 도심항공교통'],
  ['Power and energy networks', '전력 및 에너지망'],
] as const
export type Translate = (en: string, ko: string) => string
export const translate =
  (ko: boolean): Translate =>
  (a, b) =>
    ko ? b : a
export const label = (p: Page, t: Translate) => t(p.toUpperCase(), names[pages.indexOf(p)])
export const status = (s: string, t: Translate) =>
  s === 'running'
    ? t('Running', '실행 중')
    : s === 'paused'
      ? t('Paused', '일시정지')
      : t('Ready', '준비')
export const available: Page[] = [
  'home',
  'settings',
  'workspace',
  'mechanical',
  'industrial',
  'fluid',
  'transport',
  'energy',
  'aviation',
  'safety',
  'building',
  'robotics',
  'electrical',
  'multiphysics',
  'numerical',
  'fem',
  'cfd',
  'thermal',
  'electrothermal',
  'dynamics',
  'lab',
  'analytics',
]
