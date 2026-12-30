import { create } from 'zustand'
import { blank, schema, type Project } from '../core/project/model'
import { translate, type Page } from '../i18n'
const key = 'bara.projects.1'
function read(): Project[] {
  return schema.array().parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
}
let recent: Project[] = [],
  error = false
try {
  recent = read()
} catch {
  error = true
}
type State = {
  ko: boolean
  page: Page
  project: Project
  recent: Project[]
  saved?: Project
  past: Project[]
  future: Project[]
  run: 'ready' | 'paused' | 'running'
  modal: 'new' | 'open' | ''
  error: boolean
  fps: number
  selection: string[]
}
export const useEditor = create<State>(() => ({
  project: blank(),
  recent,
  ko: localStorage.getItem('lang') === 'ko',
  page: 'home',
  run: 'ready',
  modal: '',
  past: [],
  future: [],
  selection: [],
  error,
  fps: 0,
}))
export const get = useEditor.getState,
  set = useEditor.setState
export function useT() {
  return translate(useEditor((s) => s.ko))
}
export function language(ko: boolean) {
  set({ ko })
  localStorage.setItem('lang', ko ? 'ko' : 'en')
}
export function go(page: Page) {
  set({ page, run: 'ready', fps: 0 })
}
export function edit(p: Partial<Project>, selection = get().selection) {
  const { past, project } = get()
  set({ past: [...past.slice(-49), project], project: { ...project, ...p }, selection, future: [] })
}
export function history(redo = false) {
  const { past, future, project } = get(),
    list = redo ? future : past
  if (list.length)
    set({
      project: list.at(-1)!,
      selection: [],
      run: 'ready',
      past: redo ? [...past, project] : past.slice(0, -1),
      future: redo ? future.slice(0, -1) : [...future, project],
    })
}
export function save() {
  try {
    const p = { ...get().project, date: Date.now() }
    schema.parse(p)
    const recent = [p, ...read().filter((x) => x.id !== p.id)]
    localStorage.setItem(key, JSON.stringify(recent))
    set({ project: p, saved: p, recent, error: false })
    return true
  } catch {
    set({ error: true })
    return false
  }
}
export function openProject(p: Project, create = false) {
  const { project, saved, past, ko } = get()
  if (
    project !== saved &&
    (saved || past.length) &&
    !confirm(translate(ko)('Discard unsaved changes?', '저장하지 않은 변경사항을 버릴까요?'))
  )
    return
  set({ project: p, saved: create ? undefined : p, selection: [], past: [], future: [], modal: '' })
  go('workspace')
  if (create) save()
}
