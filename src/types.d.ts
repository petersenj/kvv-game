// Scheduled and planned routes from makeService. Shunting uses a separate rail graph.
interface PlatformChoice {
  ref: string
  refs: string[]
  entry: number
}

export interface Stop {
  id: string
  name: string
  sub: string
  color: string
  lat: number
  lon: number
  surface: boolean
  technical: boolean
  index: number
  /** Position of the train nose in metres along the service. */
  pos: number
  pattern: string
  single: boolean
  turnback: boolean
  nonstop: boolean
  platformCode: string
  oppositeCode: string
  railRef?: string
  platformSide?: -1 | 1
  island?: boolean
  streetTracks?: PlatformChoice
  loopTracks?: PlatformChoice
  loop?: { length: number, ref?: string, arrive: number[][], leave: number[][], link: number[][] }
  albtalPair?: 'east' | 'west'
  bay?: boolean
  north?: boolean
}

interface Bend {
  start: number
  length: number
  angle: number
}

/** Projected [x, z] points and cumulative distances in metres between two stops. */
export interface Leg {
  points: number[][]
  chain: number[]
  metres: number
  bends?: Bend[]
}

export interface Branch {
  kind?: 'bay' | 'loop' | 'platform'
  stationIndex: number
  pos: number
  title: string
  target: string
  options: { id: string, name: string, yaw: number, services?: string[], side?: string }[]
  index: number
}

export type Ramp = ReturnType<typeof import('./track/tunnel-grade.js').designRamp>

export interface Service {
  id: string
  key: string
  vehicle: string
  lineIndex: number
  color: string
  reverse: boolean
  first: number
  end: number
  destination: string
  opposite: string
  turnaround: boolean
  ids: string[]
  patterns: string[]
  selected: Partial<Record<number, string>>
  stops: Stop[]
  legs: Leg[]
  branches: Branch[]
  curves: (Bend & { leg: number, underground: boolean })[]
  ramps: Ramp[]
  custom?: boolean
  sprint?: boolean
  via?: string[]
  through?: Service
}

export interface Track {
  route: Service
  low: number
  high: number
  begin: number
  finish: number
  bayMain?: Track
  leg(s: number): number
  railOffset(s: number): number
  oneWayAt(s: number): boolean
  soloAt(s: number): boolean
  singleAt(s: number): boolean
  level(s: number): number
  height(s: number): number
  grade(s: number): number
  frame(s: number): {
    x: number, y: number, z: number, level: number, offset: number,
    a: number, c: number, b: number
  }
  at(s: number, x?: number, y?: number): [number, number, number]
}
