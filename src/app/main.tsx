import { createRoot } from 'react-dom/client'
import { useEffect, lazy, Suspense } from 'react'
import {
  Save,
  Undo2,
  Redo2,
  Play,
  Pause,
  Square,
  Settings,
  Globe,
  Folder,
  PanelLeft,
  PanelRight,
  X,
  CheckCircle2,
} from 'lucide-react'
import { useState } from 'react'
import { pages, label, icons, status, available, modules, titles, descriptions } from '../i18n'
import {
  get,
  set,
  useEditor,
  useT,
  go,
  language,
  history,
  openProject,
  save,
  edit,
} from '../stores/editor'
import { blank } from '../core/project/model'
import { Home, Info, Recent } from '../components/Home'
import '../styles/app.css'
const Lab = lazy(() => import('../workspaces/lab/Workspace'))
const Dynamics = lazy(() => import('../workspaces/dynamics/Workspace'))
const Electrothermal = lazy(() => import('../workspaces/electrothermal/Workspace'))
const Thermal = lazy(() => import('../workspaces/thermal/Workspace'))
const CFD = lazy(() => import('../workspaces/cfd/Workspace'))
const FEM = lazy(() => import('../workspaces/fem/Workspace'))
const Numerical = lazy(() => import('../workspaces/numerical/Workspace'))
const Workspace = lazy(() => import('../components/Studio'))
function Language() {
  const { ko } = useEditor()
  return (
    <label className="row">
      <Globe />
      <select
        aria-label="Language"
        value={ko ? 'ko' : 'en'}
        onChange={(e) => language(e.target.value === 'ko')}
      >
        <option value="en">EN</option>
        <option value="ko">한국어</option>
      </select>
    </label>
  )
}
export function Undo() {
  const s = useEditor(),
    t = useT()
  return (
    <>
      <button title={t('Undo', '실행 취소')} disabled={!s.past.length} onClick={() => history()}>
        <Undo2 />
      </button>
      <button title={t('Redo', '다시 실행')} disabled={!s.future.length} onClick={() => history(true)}>
        <Redo2 />
      </button>
    </>
  )
}
function App() {
  const { page, ko, run, project, saved, modal, error, fps } = useEditor(),
    t = useT(),
    [small, toggle] = useState(false),
    [info, show] = useState(false)
  const i = modules.indexOf(page),
    studio = available.includes(page) && !['home', 'settings'].includes(page)
  const state = status(run, t),
    Icon = icons[page]
  useEffect(() => {
    document.documentElement.lang = ko ? 'ko' : 'en'
  }, [ko])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === 'Escape') set({ modal: '' })
      if (e.ctrlKey && e.key === 's') {
        e.preventDefault()
        save()
      }
    }
    function unload(e: BeforeUnloadEvent) {
      const s = get()
      if (s.project !== s.saved && (s.saved || s.past.length)) e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('beforeunload', unload)
    }
  }, [])
  return (
    <div className={'shell ' + (small !== studio ? 'compact ' : '') + (info ? 'reveal' : '')}>
      <header>
        <button
          onClick={() => go('home')}
          title="BARA Industrial & Engineering Simulation Platform"
          className="brand"
        >
          <img width="32" src="/mark.svg" />
          BARA <b>SIM</b>
        </button>
        <button title={t('Navigation', '메뉴')} onClick={() => toggle(!small)}>
          <PanelLeft />
        </button>
        <span className="project row">
          <Folder />
          {project.name}
        </span>
        <span className="green dot">{state}</span>
        <span className="grow" />
        <button onClick={save} title={t('Save', '저장')}>
          <Save />
          <span>{t('Save', '저장')}</span>
        </button>
        <Undo />
        <em />
        <button
          className="run"
          disabled={!studio || page === 'lab' || run === 'running'}
          title={t('Run', '실행')}
          onClick={() => set({ run: 'running' })}
        >
          <Play fill="currentColor" />
          <span>{t('Run', '실행')}</span>
        </button>
        <button
          title={t('Pause', '일시정지')}
          disabled={
            page === 'lab' ||
            page === 'dynamics' ||
            page === 'electrothermal' ||
            page === 'thermal' ||
            page === 'cfd' ||
            page === 'fem' ||
            page === 'numerical' ||
            run !== 'running'
          }
          onClick={() => set({ run: 'paused' })}
        >
          <Pause fill="currentColor" />
        </button>
        <button
          title={t('Stop', '정지')}
          disabled={run === 'ready'}
          onClick={() => set({ run: 'ready' })}
        >
          <Square fill="currentColor" />
        </button>
        <em />
        <button title={label('settings', t)} onClick={() => go('settings')}>
          <Settings />
        </button>
        <Language />
        {!studio && (
          <button className="infoBtn" onClick={() => show(!info)}>
            <PanelRight />
          </button>
        )}
      </header>
      <div className="body">
        <nav>
          {pages.map((p) => {
            const I = icons[p]
            return (
              <button
                key={p}
                title={label(p, t)}
                className={page === p ? 'active' : ''}
                onClick={() => go(p)}
              >
                <I />
                <span>{label(p, t)}</span>
                {!available.includes(p) && <small title={t('Coming soon', '출시 예정')}>○</small>}
              </button>
            )
          })}
        </nav>
        {studio ? (
          <Suspense fallback={<main>…</main>}>
            {page === 'lab' ? (
              <Lab key={project.id} />
            ) : page === 'dynamics' ? (
              <Dynamics key={project.id} />
            ) : page === 'electrothermal' ? (
              <Electrothermal key={project.id} />
            ) : page === 'thermal' ? (
              <Thermal key={project.id} />
            ) : page === 'cfd' ? (
              <CFD key={project.id} />
            ) : page === 'fem' ? (
              <FEM key={project.id} />
            ) : page === 'numerical' ? (
              <Numerical key={project.id} />
            ) : (
              <Workspace />
            )}
          </Suspense>
        ) : (
          <>
            <main>
              {page === 'home' ? (
                <Home />
              ) : (
                <section>
                  <h2>
                    <Icon />
                    {label(page, t)}
                  </h2>
                  {page === 'settings' ? (
                    <>
                      <div className="spread">
                        {t('Language', '언어')}
                        <Language />
                      </div>
                      <label>
                        {t('Project name', '프로젝트 이름')}
                        <input
                          key={project.name}
                          maxLength={80}
                          defaultValue={project.name}
                          onBlur={(e) => {
                            if (e.target.value.trim() && e.target.value.trim() !== project.name)
                              edit({ name: e.target.value.trim() })
                          }}
                        />
                      </label>
                      <p>
                        {t(
                          'Projects are stored in this browser.',
                          '프로젝트는 이 브라우저에 저장됩니다.',
                        )}
                      </p>
                    </>
                  ) : (
                    <>
                      <h1>{titles[i]}</h1>
                      {i >= 0 && t(...(descriptions[i] as readonly [string, string]))}
                      <p>{t('COMING SOON', '출시 예정')}</p>
                      <button onClick={() => go('home')}>{label('home', t)}</button>
                    </>
                  )}
                </section>
              )}
            </main>
            <Info />
          </>
        )}
      </div>
      <footer>
        <span className="green dot">{state}</span>
        <span>FPS　{fps || '—'}</span>
        <span>{fps ? t('Rendering', '렌더링 중') : t('Renderer idle', '렌더링 대기')}</span>
        <span>{label(page, t)}</span>
        <span className="grow" />
        <CheckCircle2 />
        {project === saved ? t('Saved locally', '로컬 저장 완료') : t('Unsaved', '미저장')}
      </footer>
      {error && (
        <button className="error" onClick={() => set({ error: false })}>
          {t(
            'Local storage error. Check data and free space.',
            '저장 오류입니다. 데이터와 여유 공간을 확인하세요.',
          )}{' '}
          <X />
        </button>
      )}
      {modal && (
        <div className="shade">
          <section role="dialog">
            <button style={{ float: 'right' }} onClick={() => set({ modal: '' })}>
              <X />
            </button>
            {modal === 'new' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const name = String(new FormData(e.currentTarget).get('name')).trim()
                  if (name) openProject(blank(name), true)
                }}
              >
                <h2>{t('Create New Project', '새 프로젝트 만들기')}</h2>
                <input
                  autoFocus
                  name="name"
                  required
                  maxLength={80}
                  pattern=".*\S.*"
                  placeholder={t('Project name', '프로젝트 이름')}
                />
                <button className="primary">{t('Create', '생성')}</button>
              </form>
            ) : (
              <>
                <h2>{t('Open Project', '프로젝트 열기')}</h2>
                <Recent all />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
