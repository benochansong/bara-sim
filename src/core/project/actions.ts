import { equipment } from '../../modules/industrial/catalog'
import { edit, get, set, openProject, useEditor } from '../../stores/editor'
import { make, id, schema, type Item, type Project } from './model'
import { translate } from '../../i18n'
export function useSelected() {
  const { selection, project } = useEditor()
  return project.objects.find((o) => o.id === selection.at(-1))
}
export function select(key: string, multi = false) {
  const { selection, project } = get()
  const g = project.objects.find((x) => x.id === key)?.group
  if (g && !multi)
    return set({
      selection: [...project.objects.filter((x) => x.group === g && x.id !== key).map((x) => x.id), key],
    })
  set({
    selection: multi
      ? selection.includes(key)
        ? selection.filter((x) => x !== key)
        : [...selection, key]
      : [key],
  })
}
export function change(o: Item, patch: Partial<Item>) {
  edit({ objects: get().project.objects.map((x) => (x.id === o.id ? { ...x, ...patch } : x)) })
}
export function add(kind: Item['kind']) {
  const a = get().project.objects,
    industrial = (equipment as readonly string[]).includes(kind),
    s = industrial ? 3.2 : 1.6,
    o = make(kind, [
      (a.length % 6) * s,
      industrial && kind !== 'Industrial Motor' ? 0 : 1,
      Math.floor(a.length / 6) * s,
    ])
  append([o])
}
function append(items: Item[]) {
  const objects = [...get().project.objects]
  for (const o of items) {
    let i = 1
    do {
      o.name = o.kind + '_' + String(i++).padStart(3, '0')
    } while (objects.some((x) => x.name === o.name))
    objects.push(o)
  }
  edit(
    { objects },
    items.map((x) => x.id),
  )
}
export function batch(action: string) {
  const {
      selection,
      project: { objects },
    } = get(),
    picked = (x: Item) => selection.includes(x.id) && !x.locked
  if (action === 'all') return set({ selection: objects.filter((o) => o.visible).map((o) => o.id) })
  if (action === 'copy')
    return append(
      objects.filter(picked).map((o) => ({
        ...o,
        electric: o.electric ? { ...o.electric, x: o.electric.x + 40, y: o.electric.y + 60 } : undefined,
        line: o.line
          ? { ...o.line, from: '', to: '', sensors: o.line.sensors.map((s) => ({ ...s, id: id() })) }
          : undefined,
        id: id(),
        position: [o.position[0] + 1.5, o.position[1], o.position[2]],
      })),
    )
  if (action === 'delete') {
    const removed = new Set(objects.filter(picked).map((x) => x.id))
    const control = get().project.control
    const keep = (id: string) => (removed.has(id) ? '' : id)
    return edit(
      {
        system: {
          ...get().project.system,
          links: get().project.system.links.filter((e) => !removed.has(e.from) && !removed.has(e.to)),
          layout: Object.fromEntries(
            Object.entries(get().project.system.layout).filter(([id]) => !removed.has(id)),
          ),
        },
        control: {
          ...control,
          wires: control.wires.filter(
            (w) => !removed.has(w.a.split(':')[0]) && !removed.has(w.b.split(':')[0]),
          ),
          sensors: control.sensors.filter((s) => !removed.has(s.source)),
          actuators: control.actuators.filter((s) => !removed.has(s.target)),
        },
        objects: objects
          .filter((x) => !picked(x))
          .map((o) => {
            const e = o.equipment
            return {
              ...o,
              safety: o.safety ? { ...o.safety, target: keep(o.safety.target) } : undefined,
              building: o.building
                ? {
                    ...o.building,
                    zone: keep(o.building.zone),
                    from: keep(o.building.from),
                    pipe: keep(o.building.pipe),
                    adjacent: keep(o.building.adjacent),
                  }
                : undefined,
              line: o.line
                ? {
                    ...o.line,
                    from: keep(o.line.from),
                    to: keep(o.line.to),
                    payload: keep(o.line.payload),
                  }
                : undefined,
              drive: { ...o.drive, driver: keep(o.drive.driver) },
              physics: { ...o.physics, target: keep(o.physics.target) },
              equipment: {
                ...e,
                next: keep(e.next),
                branch: keep(e.branch),
                motor: keep(e.motor),
                source: keep(e.source),
                destination: keep(e.destination),
              },
            }
          }),
      },
      [],
    )
  }
  edit({
    objects: objects.map((x) =>
      action === 'show'
        ? { ...x, visible: true }
        : picked(x)
          ? { ...x, visible: action === 'isolate' }
          : action === 'isolate'
            ? { ...x, visible: false }
            : x,
    ),
  })
}
export function download(name: string, data: string) {
  const a = document.createElement('a')
  a.href = data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data]))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export async function importFile(f: File) {
  try {
    const p = schema.parse(JSON.parse(await f.text()))
    openProject({ ...p, id: id() }, true)
  } catch {
    alert(translate(get().ko)('Invalid scene file', '잘못된 장면 파일입니다'))
  }
}
export function camera(patch: Partial<Project['view']>) {
  const { project } = get()
  set({ project: { ...project, view: { ...project.view, ...patch } } })
}
