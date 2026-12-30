import { make, id, type Item } from '../../core/project/model'
import {
  control,
  terminal,
  sensor,
  actuator,
  rung,
  widget,
  type Kind,
  type Terminal,
  type Control,
} from './catalog'
import { pin, type Component } from './circuit'
import { example } from '../fluid/examples'
import { factoryLab } from '../industrial/Factory'
export const labs = [
  ['Ohm’s law', '옴의 법칙'],
  ['Series', '직렬'],
  ['Parallel', '병렬'],
  ['Relay control', '릴레이 제어'],
  ['Self-hold', '자기유지'],
  ['Reversing', '정역회전'],
  ['Timer', '타이머'],
  ['PLC counter', 'PLC 카운터'],
  ['AC waveform', '교류 파형'],
  ['PID response', 'PID 응답'],
  ['VFD speed', '인버터 속도'],
  ['Tank control', '수위 제어'],
]
export const presets = [
  ['Basic DC', '기본 직류'],
  ['Mixed circuit', '혼합 회로'],
  ['Relay system', '릴레이 시스템'],
  ['Start / stop', '기동·정지'],
  ['Motor interlock', '전동기 인터록'],
  ['Automatic conveyor', '자동 컨베이어'],
  ['Product sorting', '제품 분류'],
  ['Water supply', '자동 급수'],
  ['Pneumatic drive', '공압 구동'],
  ['Hydraulic drive', '유압 구동'],
  ['PID motor', 'PID 전동기'],
  ['Smart factory', '스마트 공장'],
]
export const theory = [
  'V = IR · P = VI',
  'R = ΣR · Vᵢ = IRᵢ',
  '1/R = Σ(1/Rᵢ) · Iᵢ = V/Rᵢ',
  'NO = K · NC = ¬K',
  'K = (Start ∨ K) ∧ ¬Stop',
  'F ∧ R = 0',
  'TON · t ≥ PT',
  'CTU · ↑I → C+1',
  'Vpeak = √2 Vrms',
  'u = Kp e + Ki ∫e dt + Kd de/dt',
  'Ns = 120 f / p · N = Ns(1−s)',
  'ΔV = (Qin − Qout) Δt',
]
export function device(kind: Kind, x: number, y: number, patch: Partial<Terminal> = {}): Component {
  return make(kind, [(x - 300) / 135, Math.max(0.4, (390 - y) / 135), 0], {
    electric: terminal.parse({
      x,
      y,
      wave: kind === 'AC Power Supply' ? 'Sine' : 'DC',
      resistance: kind === 'Electric Motor' ? 4 : 10,
      ...patch,
    }),
  }) as Component
}
export const lesson = (i: number) => (i < 12 ? i : [0, 1, 3, 4, 5, 7, 7, 11, 6, 6, 9, 7][i - 12])
export function exercise(i: number) {
  const j = lesson(i),
    objects: Item[] = [],
    c = control.parse({ lab: i }),
    mixed = i === 13
  let fluid = example(0).fluid
  fluid.lab = -1
  const add = (k: Kind, x: number, y: number, p: Partial<Terminal> = {}, name?: string) => {
    const o = device(k, x, y, p)
    if (name) o.name = name
    objects.push(o)
    return o
  }
  const wire = (a: Item, x: number, b: Item, y: number) =>
    c.wires.push({ id: id(), a: pin(a, x), b: pin(b, y) })
  const source = add(
      j === 8 ? 'AC Power Supply' : 'DC Power Supply',
      100,
      160,
      { angle: 90, voltage: j === 8 ? 220 : 12 },
      'V1',
    ),
    g = add('Ground Terminal', 100, 320, {}, 'GND')
  wire(source, 1, g, 0)
  function series(...items: Component[]) {
    let prev = source,
      port = 0
    for (const x of items) {
      wire(prev, port, x, 0)
      prev = x
      port = 1
    }
    wire(prev, port, g, 0)
  }
  function row(when: string, dest: string, op = 'OUT', args = '', comment = '') {
    c.program.push(rung.parse({ id: id(), when, dest, op, args, comment }))
  }
  function sense(o: Item, type: string, address: string, low = 0.5) {
    c.sensors.push(sensor.parse({ id: id(), source: o.id, address, type, low }))
  }
  function bind(o: Item, action: string, address: string, scale = 1) {
    c.actuators.push(actuator.parse({ id: id(), target: o.id, address, action, scale }))
  }
  function hmi(type: string, label: string, address: string, max = 100) {
    const n = c.widgets.length
    c.widgets.push(
      widget.parse({
        id: id(),
        type,
        label,
        address,
        x: 15 + (n % 4) * 145,
        y: 12 + Math.floor(n / 4) * 85,
        max,
      }),
    )
  }
  c.inputs = { 'I0.0': 1, 'I0.1': 0, 'I0.2': 0, AI1: 60 }
  hmi('Toggle', 'Run', 'I0.0')
  hmi('Lamp', 'Output', 'Q0.0')
  hmi('Number', 'Feedback', 'AI0', 2000)
  let selected: Item
  if (j < 3 || j === 8) {
    const a = add('Resistor', 290, 80, { resistance: j === 0 ? 6 : j === 8 ? 100 : 10 }, 'R1')
    if (j === 1) {
      const b = add('Resistor', 490, 80, { resistance: 20 }, 'R2')
      series(a, b)
      if (mixed) series(add('Resistor', 360, 220, { resistance: 30 }, 'R3'))
    } else {
      series(a)
      if (j === 2) series(add('Resistor', 290, 220, {}, 'R2'))
    }
    selected = a
    sense(a, 'Current', 'AI0')
    row('AI0>0', 'Q0.0')
  } else if (j === 3 || j === 4) {
    const start = add('Push Button', 240, 60, { switch: j === 3 }, 'Start'),
      coil = add('Relay', 540, 60, { resistance: 100 }, 'K1')
    if (j === 4) {
      const stop = add('Normally Closed Contact', 400, 60, {}, 'Stop')
      series(start, stop, coil)
      const keep = add('Normally Open Contact', 240, 145, { coil: coil.id }, 'K1 hold')
      wire(start, 0, keep, 0)
      wire(start, 1, keep, 1)
    } else series(start, coil)
    const contact = add('Normally Open Contact', 240, 240, { coil: coil.id }, 'K1 NO'),
      load = add(j === 4 ? 'Electric Motor' : 'Lamp', 490, 240, {}, 'Load')
    series(contact, load)
    if (j === 3)
      series(
        add('Normally Closed Contact', 240, 340, { coil: coil.id }, 'K1 NC'),
        add('Lamp', 490, 340, {}, 'L2'),
      )
    selected = start
    sense(coil, 'Coil', 'I0.3')
    row('I0.3', 'Q0.0')
    sense(load, 'Current', 'AI0')
  } else {
    const motor = add('Electric Motor', 350, 100, { angle: 0 }, 'M1')
    series(motor)
    motor.drive.accel = 1200
    motor.drive.decel = 1500
    selected = motor
    add('PLC', 510, 260, {}, 'PLC1')
    if (j === 5) {
      c.interlock = 'Q0.0 Q0.1'
      row('I0.0 & !I0.1 & !I0.2', 'Q0.0')
      row('I0.1 & !I0.0 & !I0.2', 'Q0.1')
      row('Q0.0 | Q0.1', 'M0.0')
      bind(motor, 'Enable', 'M0.0')
      bind(motor, 'Reverse', 'Q0.1')
      hmi('Toggle', 'Reverse', 'I0.1')
      hmi('Toggle', 'Stop', 'I0.2')
      sense(motor, 'Speed', 'AI0')
    } else if (j === 7) {
      const line = factoryLab(2)
      for (const item of line) item.position[2] -= 4
      objects.push(...line)
      sense(line[4], 'Photoelectric', 'I0.3')
      sense(line[4], 'Count', 'AI0')
      row('I0.3', 'C0', 'CTU', '5')
      row('I0.0 & !C0', 'Q0.0')
      bind(motor, 'Enable', 'Q0.0')
      for (const station of line) bind(station, 'Enable', 'Q0.0')
      if (i === 18 || i === 23) {
        const demo = example(6)
        fluid = demo.fluid
        for (const item of demo.objects) {
          item.position[2] += 3
          objects.push(item)
        }
        const cyl = demo.selected,
          valve = demo.objects.find((x) => x.kind === 'Directional Control Valve')!
        sense(cyl, 'Stroke', 'AI2')
        row('I0.3 & Q0.0', 'Q0.1')
        row('AI2>0.01', 'Q0.2')
        bind(valve, 'Direction', 'Q0.1')
        bind(line[4], 'Sort', 'Q0.2')
        hmi('Gauge', 'Stroke', 'AI2', 1.2)
        hmi('Lamp', 'Sensor', 'I0.3')
        line[4].equipment.cycle = 1.2
        line[4].equipment.sensor = 'Proximity'
      }
    } else if (j === 11 || i === 20 || i === 21) {
      const demo = example(j === 11 ? 9 : i === 20 ? 6 : 5)
      fluid = demo.fluid
      for (const item of demo.objects) {
        item.position[2] += 3
        objects.push(item)
      }
      if (j === 11) {
        const tank = demo.objects.find((x) => x.kind === 'Water Tank')!,
          reservoir = demo.objects.find((x) => x.kind === 'Reservoir')!
        reservoir.equipment.inlet = 40
        tank.equipment.outlet = 12
        sense(tank, 'Level', 'AI0')
        row('AI0<0.75 & I0.0', 'Q0.0')
        bind(demo.selected, 'Enable', 'Q0.0')
        hmi('Progress', 'Level', 'AI0', 2)
      } else {
        row('I0.0', 'Q0.0')
        bind(
          demo.objects.find((x) => x.kind === 'Directional Control Valve')!,
          'Direction',
          'Q0.0',
        )
        sense(demo.selected, 'Stroke', 'AI0')
      }
      bind(motor, 'Enable', 'Q0.0')
    } else {
      sense(motor, 'Speed', 'AI0')
      if (j === 6) {
        row('I0.0', 'T0', 'TON', '2')
        row('T0', 'Q0.0')
      } else row('I0.0', 'Q0.0')
      bind(motor, 'Enable', 'Q0.0')
      if (j === 9) {
        c.pid.enabled = true
        bind(motor, 'RPM', 'AQ0')
        hmi('Trend', 'RPM', 'AI0', 1800)
      }
      if (j === 10) {
        bind(motor, 'Frequency', 'AI1')
        hmi('Slider', 'Hz', 'AI1', 100)
      }
      const shaft = make('Shaft', [motor.position[0], motor.position[1], 1.6])
      shaft.drive.driver = motor.id
      objects.push(shaft)
    }
  }
  return { objects, control: c as Control, fluid, selected }
}
