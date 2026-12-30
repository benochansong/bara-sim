import { SystemGraph } from '../workspaces/multiphysics/Graph'
import {
  Library as MultiLibrary,
  Panel as MultiPanel,
  systemTabs,
} from '../workspaces/multiphysics/Panel'
import { label } from '../i18n'
import {
  TransportLibrary,
  TransportPanel,
  transportTabs,
  DispatchMap,
  DriveKeys,
} from '../modules/transportation/Panel'
import { EnergyPanel, EnergyLibrary, EnergyMap, energyTabs } from '../modules/energy/Panel'
import { AviationPanel, AviationLibrary, AviationMap, aviationTabs } from '../modules/aviation/Panel'
import { SafetyLibrary, SafetyPanel, safetyTabs, Trip } from '../modules/safety/Panel'
import { BuildingLibrary, BuildingPanel, buildingTabs, Plan } from '../modules/building/Panel'
import { RobotLibrary, RobotPanel, robotTabs } from '../modules/robotics/Panel'
import { ElectricalLibrary, ElectricalPanel, Safety } from '../modules/electrical/Panel'
import { electricalTabs, useWord } from '../modules/electrical/ui'
import { HMI, PLCEditor } from '../modules/electrical/Control'
import { Schematic } from '../modules/electrical/Schematic'
import { FluidLibrary, FluidPanel, fluidTabs } from '../modules/fluid/Panel'
import { useTerm } from '../i18n/terms'
import {
  Emergency,
  IndustrialLibrary,
  IndustrialLabs,
  IndustrialPanel,
  factoryTabs,
} from '../modules/industrial/Panel'
import { MechanicalLibrary, MechanicalPanel, MechanicalLabs } from '../modules/mechanical/Panel'
import { useEffect, useRef, useState } from 'react'
import {
  MousePointer2,
  Move,
  Rotate3D,
  Scaling,
  Focus,
  Grid3X3,
  Axis3D,
  Camera,
  PanelLeft,
  PanelRight,
  Copy,
  Trash2,
  Eye,
  EyeOff,
  Scan,
  Magnet,
  Download,
  Upload,
  Lock,
  Unlock,
} from 'lucide-react'
import { Controls, PhysicsPanel, Experiments } from './PhysicsPanel'
import { Analysis } from './Analysis'
import { Stage, type Tool } from '../core/rendering/Stage'
import { get, set, useEditor, useT, history } from '../stores/editor'
import { basic, type Item } from '../core/project/model'
import {
  add,
  batch,
  camera,
  change,
  select,
  useSelected,
  download,
  importFile,
} from '../core/project/actions'
import { Check, Num, Vector } from './Fields'
import { Undo } from '../app/main'
import '../styles/studio.css'
function Inspector({ o }: { o: Item }) {
  const t = useT()
  return (
    <>
      <h3>
        {t('Object', '객체')} · {o.kind}
      </h3>
      <small>{o.id}</small>
      <input
        aria-label="Name"
        maxLength={80}
        key={o.name}
        defaultValue={o.name}
        onBlur={(e) => {
          if (e.target.value.trim() && e.target.value !== o.name)
            change(o, { name: e.target.value.trim() })
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
      <Check name={t('Visible', '표시')} value={o.visible} on={(visible) => change(o, { visible })} />
      <Check name={t('Locked', '잠금')} value={o.locked} on={(locked) => change(o, { locked })} />
      <fieldset disabled={o.locked}>
        <h3>{t('Transform', '변환')}</h3>
        <Vector
          name={t('Position', '위치') + ' · m'}
          value={o.position}
          on={(position) => change(o, { position })}
        />
        <Vector
          name={t('Rotation', '회전') + ' · °'}
          value={o.rotation}
          on={(rotation) => change(o, { rotation })}
        />
        <Vector
          name={t('Scale', '크기')}
          min={0.001}
          value={o.scale}
          on={(scale) => change(o, { scale })}
        />
        <h3>{t('Material', '재질')}</h3>
        <input
          aria-label="Color"
          type="color"
          value={o.color}
          onChange={(e) => change(o, { color: e.target.value })}
        />
        {(['roughness', 'metalness', 'opacity'] as const).map((k, i) => (
          <Num
            key={k}
            name={t(k, ['거칠기', '금속성', '불투명도'][i])}
            value={o[k]}
            min={0}
            max={1}
            on={(v) => change(o, { [k]: v })}
          />
        ))}
      </fieldset>
    </>
  )
}
export default function Studio() {
  const term = useTerm()
  const [layout, layoutTo] = useState('Split'),
    word = useWord()
  const [tab, tabTo] = useState('Object')
  const el = useRef<HTMLDivElement>(null),
    ref = useRef<Stage | null>(null),
    file = useRef<HTMLInputElement>(null)
  const [stats, report] = useState(''),
    [left, L] = useState(innerWidth > 850),
    [right, R] = useState(innerWidth > 850),
    [tool, choose] = useState<Tool>('select'),
    [failed, fail] = useState(false)
  const { project, selection, page } = useEditor(),
    t = useT(),
    o = useSelected(),
    v = project.view
  useEffect(() => {
    tabTo(
      page === 'multiphysics'
        ? 'System'
        : page === 'energy'
          ? 'Energy'
          : page === 'aviation'
            ? 'Aircraft'
            : page === 'transport'
              ? 'Vehicle'
              : page === 'safety'
                ? 'Safety'
                : page === 'building'
                  ? 'Building'
                  : page === 'robotics'
                    ? 'Robot'
                    : page === 'electrical'
                      ? 'Circuit'
                      : page === 'fluid'
                        ? 'Piping'
                        : page === 'analytics'
                          ? 'Analysis'
                          : page === 'mechanical'
                            ? 'Motion'
                            : page === 'industrial'
                              ? 'Equipment'
                              : 'Object',
    )
  }, [page])
  const view = (s: string) => ref.current?.view(s)
  useEffect(() => {
    const probe = document.createElement('canvas').getContext('webgl2')
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    if (!probe) {
      fail(true)
      return
    }
    const stage = (ref.current = new Stage(el.current!, report))
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).matches('input,select') || get().modal) return
      const k = e.key.toLowerCase()
      if (e.ctrlKey && ['z', 'y', 'a', 'd'].includes(k)) {
        e.preventDefault()
        if (k === 'z' || k === 'y') history(k === 'y')
        else batch(k === 'a' ? 'all' : 'copy')
      } else if (k === 'delete') batch('delete')
      else if (k === 'escape') set({ selection: [] })
      else if (!e.ctrlKey) {
        const cmd: Record<string, string> = {
          f: 'focus',
          home: 'all',
          1: 'front',
          2: 'top',
          3: 'side',
          4: 'perspective',
        }
        if (cmd[k]) stage.view(cmd[k])
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      stage.destroy()
      window.removeEventListener('keydown', key)
    }
  }, [project.id])
  return (
    <div className="studio">
      {page === 'electrical' && (
        <div className="bar">
          <Safety />
          {electricalTabs.map((x) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                if (innerWidth > 850) {
                  R(true)
                  if (x === 'Experiment') L(true)
                } else {
                  L(x === 'Experiment')
                  R(x !== 'Experiment' && x !== 'PLC' && x !== 'Automation')
                }
                if (layout === '3D') layoutTo('Split')
              }}
            >
              {word(x)}
            </button>
          ))}
          <select aria-label="Layout" value={layout} onChange={(e) => layoutTo(e.target.value)}>
            <option value="Split">{t('Split', '분할')}</option>
            <option value="Editor">{t('Editor', '편집기')}</option>
            <option>3D</option>
          </select>
        </div>
      )}
      {page === 'multiphysics' && (
        <div className="bar">
          {systemTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'energy' && (
        <div className="bar">
          {energyTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'aviation' && (
        <div className="bar">
          {aviationTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'transport' && (
        <div className="bar">
          <DriveKeys />
          {transportTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'safety' && (
        <div className="bar">
          <Trip />
          {safetyTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'building' && (
        <div className="bar">
          {buildingTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'robotics' && (
        <div className="bar">
          {robotTabs.map(([x, k]) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(true)
                if (innerWidth <= 850) L(false)
              }}
            >
              {t(x, k)}
            </button>
          ))}
        </div>
      )}
      {page === 'fluid' && (
        <div className="bar">
          {fluidTabs.map((x, i) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                tabTo(x)
                R(innerWidth > 850 || i !== 7)
                if (innerWidth <= 850) L(i === 7)
                else if (i === 7) L(true)
              }}
            >
              {t(x, ['배관', '유체', '펌프', '밸브', '유압', '공압', '분석', '실험'][i])}
            </button>
          ))}
        </div>
      )}
      {page === 'industrial' && (
        <div className="bar">
          <Emergency />
          {factoryTabs.map((x, i) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                if (innerWidth <= 850) {
                  L(!i)
                  R(!!i)
                } else R(true)
                tabTo(i === 6 ? 'Analysis' : x)
                if (!i) L(true)
              }}
            >
              {t(x, ['공장', '설비', '생산', '컨베이어', '자동화', '유지보수', '분석'][i])}
            </button>
          ))}
        </div>
      )}
      {page === 'mechanical' && (
        <div className="bar">
          {['Create', 'Assembly', 'Motion', 'Physics', 'Analysis', 'Experiment'].map((x, i) => (
            <button
              key={x}
              className={tab === x ? 'active' : ''}
              onClick={() => {
                if (i === 0 || i === 5) {
                  if (innerWidth <= 850) R(false)
                  L(true)
                  tabTo(i ? 'Motion' : 'Object')
                } else {
                  if (innerWidth <= 850) L(false)
                  R(true)
                  tabTo(x)
                }
              }}
            >
              {t(x, ['생성', '조립', '운동', '물리', '분석', '실험'][i])}
            </button>
          ))}
        </div>
      )}
      <div className="bar">
        <button
          title={t('Library', '라이브러리')}
          onClick={() => {
            L(!left)
            if (innerWidth <= 850) R(false)
          }}
        >
          <PanelLeft />
        </button>
        {(
          [
            ['select', MousePointer2, '선택'],
            ['translate', Move, '이동'],
            ['rotate', Rotate3D, '회전'],
            ['scale', Scaling, '크기'],
          ] as const
        ).map(([k, I, ko]) => (
          <button
            key={k}
            className={tool === k ? 'active' : ''}
            title={t(k, ko)}
            onClick={() => {
              choose(k)
              if (ref.current) {
                ref.current.tool = k
                ref.current.sync()
              }
            }}
          >
            <I />
          </button>
        ))}
        <em />
        <Undo />
        <em />
        <button title="Focus (F)" onClick={() => view('focus')}>
          <Focus />
        </button>
        <button title="Frame (Home)" onClick={() => view('all')}>
          <Scan />
        </button>
        {(
          [
            ['grid', Grid3X3],
            ['axis', Axis3D],
            ['snap', Magnet],
          ] as const
        ).map(([k, I]) => (
          <button
            key={k}
            title={term(k)}
            className={v[k] ? 'active' : ''}
            onClick={() => camera({ [k]: !v[k] })}
          >
            <I />
          </button>
        ))}
        <select aria-label="Camera" value="" onChange={(e) => view(e.target.value)}>
          <option disabled value="">
            {term(v.ortho ? 'Orthographic' : 'Perspective')}
          </option>
          {['front', 'top', 'side', 'perspective', 'ortho', 'reset'].map((x, i) => (
            <option key={x} value={x}>
              {t(x, ['정면', '위', '측면', '원근', '직교', '초기화'][i])}
            </option>
          ))}
        </select>
        <button title="PNG" onClick={() => view('png')}>
          <Camera />
        </button>
        <button
          title={t('Export JSON', 'JSON 내보내기')}
          onClick={() => download(project.name + '.json', JSON.stringify(project, null, 2))}
        >
          <Download />
        </button>
        <button title={t('Import JSON', 'JSON 가져오기')} onClick={() => file.current?.click()}>
          <Upload />
        </button>
        <input
          hidden
          type="file"
          ref={file}
          accept=".json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) importFile(f)
            e.target.value = ''
          }}
        />
        <Controls />
        <span className="grow" />
        <button
          title={t('Inspector', '속성')}
          onClick={() => {
            R(!right)
            if (innerWidth <= 850) L(false)
          }}
        >
          <PanelRight />
        </button>
      </div>
      <div className="body">
        {left && (
          <aside
            className="library"
            onClick={(e) => {
              if (
                innerWidth <= 850 &&
                (e.target as HTMLElement).closest('.parts button, details>button')
              )
                L(false)
            }}
          >
            <h3>{t('Object Library', '객체 라이브러리')}</h3>
            {page === 'electrical' && <ElectricalLibrary tab={tab} />}
            {page === 'multiphysics' && <MultiLibrary />}
            {page === 'energy' && <EnergyLibrary />}
            {page === 'aviation' && <AviationLibrary />}
            {page === 'transport' && <TransportLibrary />}
            {page === 'safety' && <SafetyLibrary />}
            {page === 'building' && <BuildingLibrary />}
            {page === 'robotics' && <RobotLibrary />}
            {page === 'fluid' && <FluidLibrary tab={tab} />}
            {page === 'industrial' ? (
              <>
                <IndustrialLabs />
                <IndustrialLibrary />
              </>
            ) : null}
            {page === 'mechanical' && (
              <>
                <MechanicalLabs />
                <MechanicalLibrary />
              </>
            )}
            <details open={page === 'workspace'}>
              <summary>{t('Basic objects', '기본 객체')}</summary>
              <div className="parts">
                {basic.map((x, i) => (
                  <button
                    key={x}
                    onClick={() => {
                      add(x)
                      if (innerWidth <= 850) L(false)
                    }}
                  >
                    {t(x, ['상자', '구', '원통', '원뿔', '원환', '평면', '캡슐'][i])}
                  </button>
                ))}
              </div>
            </details>
            {page !== 'mechanical' && (
              <details>
                <summary>{t('Mechanical', '기계')}</summary>
                <MechanicalLibrary />
              </details>
            )}
            <Experiments />
            {page === 'workspace' && <IndustrialLibrary />}
            <h3>
              {page === 'electrical'
                ? t('Circuit hierarchy', '회로 계층')
                : page === 'fluid'
                  ? t('Fluid network', '배관망')
                  : t('Scene Hierarchy', '장면 계층')}{' '}
              · {project.objects.length}
            </h3>
            <div className="bar">
              {(
                [
                  ['copy', Copy],
                  ['delete', Trash2],
                  ['hide', EyeOff],
                  ['show', Eye],
                ] as const
              ).map(([a, I]) => (
                <button key={a} title={term(a)} onClick={() => batch(a)}>
                  <I />
                </button>
              ))}
              <button onClick={() => batch('all')}>{t('All', '전체')}</button>
            </div>
            {project.objects.map((x) => (
              <div key={x.id} className={'tree ' + (selection.includes(x.id) ? 'active' : '')}>
                <button onClick={(e) => select(x.id, e.shiftKey || e.ctrlKey)}>{x.name}</button>
                <button onClick={() => change(x, { locked: !x.locked })}>
                  {x.locked ? <Lock /> : <Unlock />}
                </button>
                <button onClick={() => change(x, { visible: !x.visible })}>
                  {x.visible ? <Eye /> : <EyeOff />}
                </button>
              </div>
            ))}
          </aside>
        )}
        <div className="canvases">
          {page === 'multiphysics' && project.system.split && <SystemGraph />}
          {page === 'energy' && project.grid.split && <EnergyMap />}
          {page === 'aviation' && project.sky.split && <AviationMap />}
          {page === 'transport' && project.mobility.split && <DispatchMap />}
          {page === 'building' && project.climate.split && <Plan />}
          {page === 'electrical' &&
            layout !== '3D' &&
            (tab === 'PLC' ? <PLCEditor /> : tab === 'Automation' ? <HMI /> : <Schematic />)}
          <div
            className="viewport"
            style={{ display: page === 'electrical' && layout === 'Editor' ? 'none' : undefined }}
            ref={el}
          >
            {failed && <p>{t('WebGL 2 required', 'WebGL 2가 필요합니다')}</p>}
            <div className="hud">
              {label(page, t)}　/　{term(tool)}　·　{o?.name || '—'}　({selection.length}/
              {project.objects.length})　{stats}
            </div>
          </div>
        </div>
        {right && (
          <aside className="inspector">
            <div className="bar">
              {['Object', 'Physics', 'Analysis'].map((x, i) => (
                <button key={x} className={tab === x ? 'active' : ''} onClick={() => tabTo(x)}>
                  {t(x, ['속성', '물리', '분석'][i])}
                </button>
              ))}
            </div>
            {page === 'multiphysics' && systemTabs.some(([x]) => x === tab) ? (
              <MultiPanel tab={tab} />
            ) : page === 'energy' && energyTabs.some(([x]) => x === tab) ? (
              <EnergyPanel tab={tab} />
            ) : page === 'aviation' && aviationTabs.some(([x]) => x === tab) ? (
              <AviationPanel tab={tab} />
            ) : page === 'transport' && transportTabs.some(([x]) => x === tab) ? (
              <TransportPanel tab={tab} />
            ) : page === 'safety' && safetyTabs.some(([x]) => x === tab) ? (
              <SafetyPanel tab={tab} capture={() => ref.current?.capture() ?? ''} />
            ) : page === 'building' && buildingTabs.some(([x]) => x === tab) ? (
              <BuildingPanel tab={tab} />
            ) : page === 'robotics' && robotTabs.some(([x]) => x === tab) ? (
              <RobotPanel tab={tab} />
            ) : page === 'electrical' && electricalTabs.includes(tab) ? (
              <ElectricalPanel tab={tab} />
            ) : page === 'fluid' && fluidTabs.includes(tab) ? (
              <FluidPanel tab={tab} />
            ) : factoryTabs.includes(tab) ? (
              <IndustrialPanel tab={tab} />
            ) : tab === 'Motion' || tab === 'Assembly' ? (
              <MechanicalPanel assembly={tab === 'Assembly'} />
            ) : tab === 'Physics' ? (
              <PhysicsPanel />
            ) : tab === 'Analysis' ? (
              <Analysis />
            ) : o ? (
              <Inspector key={o.id} o={o} />
            ) : (
              <p>{t('Select an object to edit its properties.', '속성을 편집할 객체를 선택하세요.')}</p>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
