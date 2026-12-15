// 백엔드 평가 API (docs/api/README.md). 응답 타입은 서버 DTO와 같은 모양.
// 체험판(vite --mode demo)에서는 서버 대신 브라우저 안의 같은 규칙(src/demo/)으로 답한다.
import { ApiError } from './apiError.ts'
import catalogJson from './demo/catalog.json'
import { createDemoApi } from './demo/server.ts'

export { ApiError }

export type Side = 'L' | 'R'
export type TestResponse = 'FELT' | 'NONE' | 'HURT'
export type ZoneRatios = Record<string, number>

export interface Catalog {
  zones: { id: string; name: string; view: string; sided: boolean }[]
  muscles: { id: string; name: string; zones: { zoneId: string; weight: number }[]; testMoves: string[]; stretchMoves: string[] }[]
  moves: { id: string; name: string; testGuide: string | null; stretchGuide: string; animationKey: string }[]
}

export interface Assessment {
  id: number
  status: 'IN_PROGRESS' | 'CONCLUDED' | 'FLAGGED'
  side: Side
  painBefore: number
  usualZones: { zoneId: string; name: string; ratio: number }[]
  candidates: { muscleId: string; name: string; share: number }[]
  tests: { seq: number; moveId: string; moveName: string; response: TestResponse; zones: { zoneId: string; name: string; ratio: number }[] }[]
  nextTest: { moveId: string; name: string; guide: string; animationKey: string } | null
  flagReason: string | null
}

export interface RoutineStep {
  order: number
  moveId: string
  name: string
  guide: string
  animationKey: string
  targetMuscleId: string
  targetMuscleName: string
  /** 부위 이름 (ID 아님) */
  targetZones: string[]
  holdSeconds: number
  sets: number
}

export interface Conclusion {
  assessmentId: number
  engineVersion: string
  unsure: boolean
  topMuscle: { id: string; name: string; share: number } | null
  candidates: { id: string; name: string; share: number }[]
  evidence: { usualZones: string[]; tests: { moveName: string; response: string; zones: string[] }[] }
  intensity: { level: number; guide: string; cautions: string[] }
  routine: RoutineStep[]
}

const BASE = '/api/v1'

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, { headers: { 'Content-Type': 'application/json' }, ...init })
  } catch {
    throw new ApiError(0, 'NETWORK', '서버에 연결하지 못했어요.')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(res.status, body?.code ?? 'UNKNOWN', body?.message ?? `요청이 실패했어요 (${res.status})`)
  }
  return body as T
}

const httpApi = {
  catalog: () => call<Catalog>('/catalog'),
  start: (zoneRatios: ZoneRatios, side: Side, painBefore: number, inputText?: string) =>
    call<Assessment>('/assessments', { method: 'POST', body: JSON.stringify({ zoneRatios, side, painBefore, inputText }) }),
  testResult: (id: number, moveId: string, response: TestResponse, zoneRatios?: ZoneRatios) =>
    call<Assessment>(`/assessments/${id}/test-results`, { method: 'POST', body: JSON.stringify({ moveId, response, zoneRatios }) }),
  conclude: (id: number) => call<Conclusion>(`/assessments/${id}/conclusion`, { method: 'POST' }),
}

/** 체험판이면 true. 서버 없이 브라우저에서 판단한다. */
export const DEMO = import.meta.env.MODE === 'demo'

export const api: typeof httpApi = DEMO ? createDemoApi(catalogJson as unknown as Catalog) : httpApi
