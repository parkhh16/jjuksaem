// 체험판 전용: backend AssessmentService를 브라우저 메모리로 옮긴 것. 응답 모양과 오류 코드가 서버와 같다.
// 저장은 하지 않는다 (새로고침하면 사라짐).
import { ApiError } from '../apiError.ts'
import type { Assessment, Catalog, Conclusion, Side, TestResponse, ZoneRatios } from '../api.ts'
import { detectRisk, Engine, ENGINE_VERSION, type Observation, type Ratios } from './engine.ts'

const HOLD_SECONDS = 30
const SETS = 2
const CAUTIONS = ['반동 없이 천천히, 끝 지점에서 버티기', '숨은 참지 말고 내쉬면서 조금 더', '날카롭게 찌르거나 저리면 바로 멈추기']

const ERRORS = {
  INVALID_REQUEST: [400, '요청 값이 올바르지 않습니다.'],
  NO_VALID_ZONE: [400, '카탈로그에 있는 부위가 하나도 없습니다.'],
  UNEXPECTED_TEST_MOVE: [400, '지금 해야 할 확인 동작이 아닙니다.'],
  ASSESSMENT_NOT_FOUND: [404, '평가를 찾을 수 없습니다.'],
  ASSESSMENT_FLAGGED: [409, '위험 신호로 중단된 평가입니다. 진료를 먼저 권합니다.'],
  ASSESSMENT_CONCLUDED: [409, '이미 결론이 난 평가입니다.'],
  NO_MORE_TESTS: [409, '더 할 확인 동작이 없습니다. 결론을 요청하세요.'],
  NO_MATCHING_MUSCLE: [422, '칠한 부위에 맞는 근육 데이터가 없습니다.'],
} as const

function fail(code: keyof typeof ERRORS, message?: string): never {
  const [status, msg] = ERRORS[code]
  throw new ApiError(status, code, message ?? msg)
}

interface Stored {
  id: number
  status: Assessment['status']
  side: string
  painBefore: number
  zones: Ratios
  flagReason: string | null
  tests: { seq: number; moveId: string; response: TestResponse; zones: Ratios }[]
  result: Conclusion | null
}

const round = (v: number) => Math.round(v * 1000) / 1000

/** delayMs: 서버처럼 잠깐 기다렸다 답한다 (화면의 대기 상태가 그대로 보이게). 비교 테스트에서는 0. */
export function createDemoApi(catalog: Catalog, { delayMs = 120 } = {}) {
  const later = <T>(fn: () => T): Promise<T> =>
    new Promise((resolve, reject) => setTimeout(() => { try { resolve(structuredClone(fn())) } catch (e) { reject(e) } }, delayMs))
  const engine = new Engine(catalog)
  const zoneById = new Map(catalog.zones.map((z) => [z.id, z]))
  const muscleById = new Map(catalog.muscles.map((m) => [m.id, m]))
  const moveById = new Map(catalog.moves.map((m) => [m.id, m]))
  const store = new Map<number, Stored>()
  let seq = 0

  const observations = (a: Stored): Observation[] => a.tests.map((t) => ({ moveId: t.moveId, response: t.response, zoneRatios: t.zones }))
  const moveIds = (a: Stored) => a.tests.map((t) => t.moveId)

  const zoneShares = (r: Ratios) =>
    [...r].filter(([id]) => zoneById.has(id)).sort((x, y) => y[1] - x[1])
      .map(([zoneId, ratio]) => ({ zoneId, name: zoneById.get(zoneId)!.name, ratio: round(ratio) }))
  const zoneNames = (r: Ratios) => zoneShares(r).map((z) => z.name)

  function find(id: number): Stored {
    return store.get(id) ?? fail('ASSESSMENT_NOT_FOUND')
  }
  function requireInProgress(a: Stored) {
    if (a.status === 'FLAGGED') fail('ASSESSMENT_FLAGGED')
    if (a.status === 'CONCLUDED') fail('ASSESSMENT_CONCLUDED')
  }

  function view(a: Stored): Assessment {
    let candidates: Assessment['candidates'] = []
    let nextTest: Assessment['nextTest'] = null
    if (a.status !== 'FLAGGED') {
      const scores = engine.scores(a.zones, observations(a))
      candidates = engine.rank(scores).slice(0, 5)
        .map((c) => ({ muscleId: c.muscleId, name: muscleById.get(c.muscleId)!.name, share: round(c.share) }))
      if (a.status === 'IN_PROGRESS') {
        const id = engine.nextTest(scores, moveIds(a))
        const m = id ? moveById.get(id)! : null
        nextTest = m ? { moveId: m.id, name: m.name, guide: m.testGuide as string, animationKey: m.animationKey } : null
      }
    }
    return {
      id: a.id, status: a.status, side: a.side as Side, painBefore: a.painBefore,
      usualZones: zoneShares(a.zones), candidates,
      tests: a.tests.map((t) => ({ seq: t.seq, moveId: t.moveId, moveName: moveById.get(t.moveId)!.name, response: t.response, zones: zoneShares(t.zones) })),
      nextTest, flagReason: a.flagReason,
    }
  }

  function intensity(pain: number): Conclusion['intensity'] {
    if (pain >= 7) return { level: 2, guide: '아주 살살, 당김이 10점 중 2~3점', cautions: CAUTIONS }
    if (pain >= 4) return { level: 3, guide: '기분 좋게 당기는 정도, 10점 중 4~6점', cautions: CAUTIONS }
    return { level: 4, guide: '기분 좋게 당기는 정도, 10점 중 4~6점', cautions: CAUTIONS }
  }

  return {
    catalog: () => later(() => catalog),

    start: (zoneRatios: ZoneRatios, side: Side, painBefore: number, inputText?: string) => later(() => {
      if (!zoneRatios || Object.keys(zoneRatios).length === 0) fail('INVALID_REQUEST', 'zoneRatios: must not be empty')
      if (!['L', 'R', 'B'].includes(side)) fail('INVALID_REQUEST', 'side: must not be null')
      if (!Number.isInteger(painBefore) || painBefore < 0 || painBefore > 10) fail('INVALID_REQUEST', 'painBefore: must be between 0 and 10')
      const zones = engine.normalize(zoneRatios)
      if (zones.size === 0) fail('NO_VALID_ZONE')
      const risk = detectRisk(inputText)
      const a: Stored = {
        id: ++seq, status: risk ? 'FLAGGED' : 'IN_PROGRESS', side, painBefore, zones,
        flagReason: risk ? `위험 신호 표현: ${risk}` : null, tests: [], result: null,
      }
      store.set(a.id, a)
      return view(a)
    }),

    testResult: (id: number, moveId: string, response: TestResponse, zoneRatios?: ZoneRatios) => later(() => {
      const a = find(id)
      requireInProgress(a)
      const expected = engine.nextTest(engine.scores(a.zones, observations(a)), moveIds(a)) ?? fail('NO_MORE_TESTS')
      if (expected !== moveId) fail('UNEXPECTED_TEST_MOVE', `지금 해야 할 확인 동작은 ${expected}입니다.`)
      const felt = response === 'FELT' ? engine.normalize(zoneRatios) : new Map<string, number>()
      if (response === 'FELT' && felt.size === 0) fail('NO_VALID_ZONE', 'FELT 응답에는 당긴 부위가 하나 이상 있어야 합니다.')
      a.tests.push({ seq: a.tests.length + 1, moveId, response, zones: felt })
      return view(a)
    }),

    conclude: (id: number) => later((): Conclusion => {
      const a = find(id)
      if (a.status === 'CONCLUDED') return a.result!
      requireInProgress(a)
      const c = engine.conclude(a.zones, observations(a)) ?? fail('NO_MATCHING_MUSCLE')
      const candidates = c.candidates.map((x) => ({ id: x.muscleId, name: muscleById.get(x.muscleId)!.name, share: round(x.share) }))
      const result: Conclusion = {
        assessmentId: a.id,
        engineVersion: ENGINE_VERSION,
        unsure: c.unsure,
        topMuscle: candidates[0],
        candidates,
        evidence: {
          usualZones: zoneNames(a.zones),
          tests: a.tests.map((t) => ({ moveName: moveById.get(t.moveId)!.name, response: t.response, zones: zoneNames(t.zones) })),
        },
        intensity: intensity(a.painBefore),
        routine: c.routine.map((item, i) => {
          const move = moveById.get(item.moveId)!
          const target = item.targetMuscleId ? muscleById.get(item.targetMuscleId)! : null
          return {
            order: i + 1, moveId: move.id, name: move.name, guide: move.stretchGuide, animationKey: move.animationKey,
            targetMuscleId: target?.id ?? null, targetMuscleName: target?.name ?? null,
            targetZones: target ? target.zones.slice(0, 2).map((zw) => zoneById.get(zw.zoneId)!.name) : [],
            holdSeconds: HOLD_SECONDS, sets: SETS,
          } as Conclusion['routine'][number]
        }),
      }
      a.status = 'CONCLUDED'
      a.result = result
      return result
    }),
  }
}
