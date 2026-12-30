import { z } from 'zod'
export const supplies = [
  'DC Power Supply',
  'AC Power Supply',
  'Battery',
  'Transformer',
  'Generator',
  'Ground Terminal',
] as const
export const passive = [
  'Resistor',
  'Variable Resistor',
  'Capacitor',
  'Inductor',
  'Diode',
  'LED',
] as const
export const switches = [
  'Push Button',
  'Toggle Switch',
  'Selector Switch',
  'Limit Switch',
  'Emergency Stop Switch',
  'Normally Open Contact',
  'Normally Closed Contact',
] as const
export const protection = [
  'Fuse',
  'Circuit Breaker',
  'Thermal Overload Relay',
  'Earth Leakage Circuit Breaker',
] as const
export const relays = ['Relay', 'Magnetic Contactor', 'Timer Relay', 'Auxiliary Relay'] as const
export const logic = [...relays, 'Counter', 'PLC', 'Terminal Block'] as const
export const loads = [
  'Lamp',
  'Buzzer',
  'Electric Motor',
  'Solenoid',
  'Heater',
  'Industrial Fan',
] as const
export const meters = [
  'Voltmeter',
  'Ammeter',
  'Ohmmeter',
  'Wattmeter',
  'Multimeter',
  'Oscilloscope',
] as const
export const panels = [
  'Control Cabinet',
  'DIN Rail',
  'Cable Duct',
  'Cooling Fan',
  'Indicator Lamp',
  'Linear Actuator',
] as const
export const electricKinds = [
  ...supplies,
  ...passive,
  ...switches,
  ...protection,
  ...logic,
  ...loads,
  ...meters,
  ...panels,
] as const
export type Kind = (typeof electricKinds)[number]
export const has = (a: readonly string[], v: string) => a.includes(v)
export const sources = ['DC Power Supply', 'AC Power Supply', 'Battery', 'Generator']
export const pending = ['Transformer', 'Capacitor', 'Inductor', 'Diode', 'LED']
export const signals = [
  'Proximity',
  'Photoelectric',
  'Limit',
  'Temperature',
  'Pressure',
  'Flow',
  'Level',
  'Speed',
  'Position',
  'Weight',
  'Vibration',
  'Current',
  'Voltage',
  'Count',
  'Stroke',
  'Switch',
  'Coil',
  'Vehicle queue',
  'Vehicle SOC',
  'Road volume',
  'Zone temperature',
  'Zone humidity',
  'Zone CO2',
  'Zone power',
  'Robot Ready',
  'Robot Busy',
  'Robot Complete',
  'Robot Fault',
  'Gripper Open',
  'Gripper Closed',
  'Product Detected',
  'Target Reached',
  'Robot Output',
  'Robot Progress',
  'Fluid sensor',
] as const
export const commands = [
  'Enable',
  'Reverse',
  'RPM',
  'Frequency',
  'Valve %',
  'Direction',
  'Inlet',
  'Position',
  'Sort',
  'Lamp',
  'Heat',
  'Force X',
] as const
export const motorTypes = [
  'DC',
  'Single-phase induction',
  'Three-phase induction',
  'Synchronous',
  'Servo',
  'Stepper',
] as const
export const waveforms = ['Sine', 'Square', 'Triangle', 'DC'] as const
const number = z.number().min(-1e9).max(1e9),
  nat = number.min(0),
  positive = number.min(1e-8),
  txt = z.string().max(120).default(''),
  off = z.boolean().default(false),
  on = z.boolean().default(true)
export const terminal = z.object({
  x: number.default(120),
  y: number.default(100),
  angle: number.default(0),
  resistance: positive.default(10),
  voltage: nat.default(12),
  limit: positive.default(100),
  capacity: positive.default(10),
  hz: nat.default(60),
  phase: number.default(0),
  phases: z.enum(['1', '3']).default('1'),
  wave: z.enum(waveforms).default('DC'),
  switch: off,
  coil: txt,
  delay: nat.default(0),
  release: nat.default(0),
  trip: positive.default(10),
  leak: nat.default(0),
  motor: z.enum(motorTypes).default('Three-phase induction'),
  poles: z.int().min(2).max(40).default(4),
  slip: nat.max(0.99).default(0.0333333333),
  efficiency: positive.max(1).default(0.9),
  door: off,
  scale: positive.default(1),
  timeScale: positive.default(0.04),
})
export const wire = z.object({ id: z.uuid(), a: z.string(), b: z.string() })
export const instructions = [
  'OUT',
  'SET',
  'RESET',
  'TON',
  'TOF',
  'TP',
  'CTU',
  'CTD',
  'MOVE',
  'ADD',
  'SUB',
  'AND',
  'OR',
  'NOT',
  'XOR',
  'NAND',
  'NOR',
  'TIMER',
  'COUNTER',
  'COMPARE',
  'MULTIPLY',
  'DIVIDE',
  'SELECT',
  'LIMIT',
] as const
export const rung = z.object({
  id: z.uuid(),
  block: off,
  when: txt,
  op: z.enum(instructions).default('OUT'),
  dest: z.string().max(24).default('Q0.0'),
  args: txt,
  comment: txt,
})
export type Rung = z.infer<typeof rung>
export const sensor = z.object({
  id: z.uuid(),
  source: txt,
  type: z.enum(signals).default('Switch'),
  address: z.string().default('I0.0'),
  low: number.default(0.5),
  high: number.default(1e9),
  delay: nat.default(0),
  bias: number.default(0),
  alarm: number.default(1e9),
  tag: txt,
})
export const actuator = z.object({
  id: z.uuid(),
  target: txt,
  action: z.enum(commands).default('Enable'),
  address: z.string().default('Q0.0'),
  scale: number.default(1),
})
export const widgets = [
  'Start',
  'Stop',
  'Toggle',
  'Lamp',
  'Number',
  'Gauge',
  'Analog',
  'Slider',
  'Progress',
  'Trend',
  'Alarm',
  'Status',
] as const
export const widget = z.object({
  id: z.uuid(),
  type: z.enum(widgets).default('Toggle'),
  label: txt,
  address: z.string().default('I0.0'),
  x: nat.default(10),
  y: nat.default(10),
  w: positive.default(125),
  h: positive.default(60),
  max: positive.default(100),
  color: z
    .string()
    .regex(/^#[a-f0-9]{6}$/i)
    .default('#37deae'),
})
const pid = z.object({
  enabled: off,
  mode: z.enum(['P', 'PI', 'PD', 'PID', 'Manual']).default('PID'),
  setpoint: number.default(900),
  input: z.string().default('AI0'),
  output: z.string().default('AQ0'),
  kp: number.default(0.55),
  ki: number.default(1),
  kd: number.default(0.01),
  min: number.default(0),
  max: number.default(1800),
  period: positive.min(0.005).default(0.05),
  filter: nat.default(0.1),
  manual: number.default(0),
})
export const control = z.object({
  version: z.literal(1).default(1),
  lab: z.int().default(-1),
  wires: z.array(wire).max(2000).default([]),
  program: z.array(rung).max(256).default([]),
  sensors: z.array(sensor).max(128).default([]),
  actuators: z.array(actuator).max(128).default([]),
  widgets: z.array(widget).max(128).default([]),
  inputs: z.record(z.string(), number).default({}),
  period: positive.min(0.005).max(10).default(0.02),
  running: on,
  isolated: off,
  emergency: off,
  interlock: txt,
  pid: pid.prefault({}),
  snap: on,
  metric: z.string().default('Voltage V'),
})
export type Control = z.infer<typeof control>
export type Terminal = z.infer<typeof terminal>
