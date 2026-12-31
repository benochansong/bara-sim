import {
  Activity,
  ArrowRight,
  Clock3,
  Cpu,
  FolderOpen,
  FolderPlus,
  Layers3,
  LayoutGrid,
  Plus,
  Box,
  BookOpen,
  ChevronRight,
  Info as Details,
} from 'lucide-react'
import { modules, available, label, status, colors, titles, descriptions, icons } from '../i18n'
import { get, edit, useEditor, useT, set, go, openProject } from '../stores/editor'
export function Recent({ all = false }) {
  const { recent, ko } = useEditor(),
    t = useT()
  return recent.length ? (
    <div>
      {recent.slice(0, all ? undefined : 3).map((p) => (
        <button className="wide" key={p.id} onClick={() => openProject(p)}>
          <FolderOpen />
          {p.name}
          <span className="grow" />
          {new Date(p.date).toLocaleString(ko ? 'ko' : 'en')}
          <ChevronRight />
        </button>
      ))}
    </div>
  ) : (
    <div className="empty">
      <FolderPlus />
      {t('No recent projects yet', '최근 프로젝트가 없습니다')}
      <button onClick={() => set({ modal: 'new' })}>
        {t('Create your first project', '첫 프로젝트 만들기')} <ArrowRight />
      </button>
    </div>
  )
}
export function Home() {
  const t = useT()
  return (
    <>
      <div className="hero">
        <h1>
          {t('Welcome to', '환영합니다,')} <strong>BARA SIM</strong>
        </h1>
        <p>{t('DESIGN. SIMULATE. ANALYZE.', '설계. 시뮬레이션. 분석.')}</p>
        <div className="row">
          <button className="primary" onClick={() => set({ modal: 'new' })}>
            <Plus />
            {t('Create New Project', '새 프로젝트 만들기')}
          </button>
          <button onClick={() => set({ modal: 'open' })}>
            <FolderOpen />
            {t('Open Project', '프로젝트 열기')}
          </button>
          <button
            onClick={() => {
              const { lab } = get().project
              if (lab.id !== 100) edit({ lab: { ...lab, id: 100 } })
              go('lab')
            }}
          >
            <Activity />
            {t('Facility report', '통합 설비 보고서')}
            <ArrowRight />
          </button>
        </div>
      </div>
      <h2>
        <Clock3 />
        {t('Recent Projects', '최근 프로젝트')}
      </h2>
      <Recent />
      <h2>
        <LayoutGrid />
        {t('Simulation Modules', '시뮬레이션 모듈')}
      </h2>
      <div className="cards">
        {modules.map((p, i) => {
          const I = icons[p],
            ok = available.includes(p),
            ko = label(p, (_, b) => b)
          return (
            <button key={p} className="card" onClick={() => go(p)}>
              <div className="spread">
                <I style={{ color: colors[i], background: colors[i] + '16' }} />
                <small className={ok ? 'green dot' : ''}>
                  {ok ? t('AVAILABLE', '사용 가능') : t('COMING SOON', '출시 예정')}
                </small>
              </div>
              <b>{t(titles[i], ko)}</b>
              <span>{t(ko, titles[i])}</span>
              <p>{t(descriptions[i][0], descriptions[i][1])}</p>
              <div className="spread">
                {t('Open', '열기')}
                <ArrowRight />
              </div>
            </button>
          )
        })}
      </div>
      <h2>
        <BookOpen />
        {t('Quick Start', '빠른 시작')}
      </h2>
      <div className="row quick">
        <button onClick={() => go('workspace')}>
          <Box />
          {t('Explore workspace', '작업공간 둘러보기')}
          <ChevronRight />
        </button>
        <button onClick={() => go('settings')}>
          <Details />
          {t('Project settings', '프로젝트 설정')}
          <ChevronRight />
        </button>
      </div>
    </>
  )
}
export function Info() {
  const { project, page, run, fps } = useEditor(),
    t = useT()
  return (
    <aside className="info">
      <h2>
        <Layers3 />
        {t('Project Information', '프로젝트 정보')}
      </h2>
      <div className="file row">
        <Box />
        {project.name}
      </div>
      <dl>
        <dt>{t('Active Module', '활성 모듈')}</dt>
        <dd>{label(page, t)}</dd>
        <dt>{t('Simulation Status', '시뮬레이션 상태')}</dt>
        <dd className="green dot">{status(run, t)}</dd>
        <dt>{t('Object Count', '객체 수')}</dt>
        <dd>{project.objects.length}</dd>
      </dl>
      <h2>
        <Activity />
        {t('Performance Monitor', '성능 모니터')}
      </h2>
      <dl>
        <dt>{t('Frame rate', '프레임 속도')}</dt>
        <dd>{fps || '—'} FPS</dd>
        <dt>{t('Rendering', '렌더링')}</dt>
        <dd>{fps ? 'WebGL 2' : t('Idle', '대기')}</dd>
      </dl>
      <h2>
        <Cpu />
        {t('System Information', '시스템 정보')}
      </h2>
      <dl>
        <dt>{t('Version', '버전')}</dt>
        <dd>0.1.0</dd>
        <dt>{t('CPU threads', 'CPU 스레드')}</dt>
        <dd>{navigator.hardwareConcurrency || '—'}</dd>
        <dt>{t('Display', '화면')}</dt>
        <dd>
          {screen.width} × {screen.height}
        </dd>
        <dt>{t('Storage', '저장소')}</dt>
        <dd>{t('Local', '로컬')}</dd>
      </dl>
    </aside>
  )
}
