// 체험판 전용: backend 규칙 엔진(InferenceEngine, RiskKeywordDetector)을 그대로 옮긴 것.
// 진짜 판단은 백엔드가 한다. 백엔드 규칙을 바꾸면 이 파일도 같이 고치고 tests/parity_test.mjs로 결과가 같은지 확인한다.
import type { Catalog } from '../api.ts'

/** backend InferenceEngine.VERSION과 같아야 한다. */
export const ENGINE_VERSION = '1.0.0'

const CANDIDATE_POOL = 5
const MAX_TESTS = 2
const CONFIDENT_SHARE = 0.6
const UNSURE_SHARE = 0.35
const SECOND_MUSCLE_SHARE = 0.22
const TOP_TEST_BONUS = 0.08
const MAX_ROUTINE = 4

export type Ratios = Map<string, number>
export type Response = 'FELT' | 'NONE' | 'HURT'
export interface Observation { moveId: string; response: Response; zoneRatios: Ratios }
export interface Candidate { muscleId: string; share: number }
export interface Conclusion { candidates: Candidate[]; unsure: boolean; routine: { moveId: string; targetMuscleId: string | null }[] }

type Muscle = Catalog['muscles'][number]

export class Engine {
  private zones: Set<string>
  private muscles: Map<string, Muscle>

  constructor(catalog: Catalog) {
    this.zones = new Set(catalog.zones.map((z) => z.id))
    this.muscles = new Map(catalog.muscles.map((m) => [m.id, m]))
  }

  private static overlap(m: Muscle, ratios: Ratios): number {
    let sum = 0
    for (const zw of m.zones) sum += (ratios.get(zw.zoneId) ?? 0) * zw.weight
    return sum
  }

  /** 카탈로그에 없는 부위와 0 이하 값을 버리고 합이 1이 되게 맞춘다. */
  normalize(ratios: Record<string, number> | Ratios | null | undefined): Ratios {
    const kept: Ratios = new Map()
    const entries = ratios instanceof Map ? ratios.entries() : Object.entries(ratios ?? {})
    for (const [zone, r] of entries) {
      if (r != null && r > 0 && this.zones.has(zone)) kept.set(zone, r)
    }
    let sum = 0
    for (const v of kept.values()) sum += v
    if (sum > 0) for (const [k, v] of kept) kept.set(k, v / sum)
    return kept
  }

  scores(usualZones: Ratios, observations: Observation[]): Map<string, number> {
    const usual = this.normalize(usualZones)
    const scores = new Map<string, number>()
    for (const m of this.muscles.values()) {
      const v = Engine.overlap(m, usual)
      if (v > 0) scores.set(m.id, v)
    }
    for (const obs of observations) this.apply(scores, obs)
    return scores
  }

  private apply(scores: Map<string, number>, obs: Observation) {
    const felt = obs.response === 'FELT' ? this.normalize(obs.zoneRatios) : new Map<string, number>()
    for (const [id, score] of scores) {
      const m = this.muscles.get(id)!
      const stretched = m.testMoves.includes(obs.moveId)
      const f = Engine.overlap(m, felt)
      const factor =
        obs.response === 'HURT' ? (stretched ? 1.3 : 0.9)
        : obs.response === 'NONE' ? (stretched ? 0.45 : 1.15)
        : stretched ? 0.5 + 2 * f : 0.85 + 0.4 * f
      scores.set(id, score * factor)
    }
  }

  /** 점수를 비율로 바꿔 높은 순으로 정렬한다. 동점이면 카탈로그 순서 (정렬이 안정적이라 유지된다). */
  rank(scores: Map<string, number>): Candidate[] {
    let total = 0
    for (const v of scores.values()) total += v
    if (total <= 0) return []
    const list = [...scores].map(([muscleId, v]) => ({ muscleId, share: v / total }))
    return list.sort((a, b) => b.share - a.share)
  }

  nextTest(scores: Map<string, number>, doneMoves: string[]): string | null {
    const ranked = this.rank(scores)
    if (ranked.length === 0 || doneMoves.length >= MAX_TESTS) return null
    if (ranked[0].share >= CONFIDENT_SHARE && doneMoves.length > 0) return null
    const pool = ranked.slice(0, CANDIDATE_POOL)
    const options = new Set<string>()
    for (const c of pool) for (const t of this.muscles.get(c.muscleId)!.testMoves) if (!doneMoves.includes(t)) options.add(t)
    const topTests = this.muscles.get(pool[0].muscleId)!.testMoves
    let best: string | null = null
    let bestValue = -Infinity
    for (const t of options) {
      let on = 0
      let off = 0
      for (const c of pool) {
        if (this.muscles.get(c.muscleId)!.testMoves.includes(t)) on += c.share
        else off += c.share
      }
      const value = (pool.length === 1 ? on : 1 - Math.abs(on - off)) + (topTests.includes(t) ? TOP_TEST_BONUS : 0)
      if (value > bestValue) {
        bestValue = value
        best = t
      }
    }
    return best
  }

  conclude(usualZones: Ratios, observations: Observation[]): Conclusion | null {
    const ranked = this.rank(this.scores(usualZones, observations))
    if (ranked.length === 0) return null
    const top = ranked[0]
    const second = ranked.length > 1 ? ranked[1] : null
    const unsure = second != null && top.share < UNSURE_SHARE

    const moves = new Set(this.muscles.get(top.muscleId)!.stretchMoves)
    if (second != null && second.share >= SECOND_MUSCLE_SHARE) {
      this.muscles.get(second.muscleId)!.stretchMoves.slice(0, unsure ? 2 : 1).forEach((m) => moves.add(m))
    }
    const hurt = new Set(observations.filter((o) => o.response === 'HURT').map((o) => o.moveId))
    const top3 = ranked.slice(0, 3)
    const usual = this.normalize(usualZones)
    const routine = [...moves]
      .filter((m) => !hurt.has(m))
      .slice(0, MAX_ROUTINE)
      .map((moveId) => ({ moveId, targetMuscleId: this.targetMuscle(moveId, top3, usual) }))
    return { candidates: top3, unsure, routine }
  }

  private targetMuscle(moveId: string, top3: Candidate[], usual: Ratios): string | null {
    for (const c of top3) if (this.muscles.get(c.muscleId)!.stretchMoves.includes(moveId)) return c.muscleId
    let best: string | null = null
    let bestValue = -Infinity
    for (const m of this.muscles.values()) {
      if (!m.stretchMoves.includes(moveId)) continue
      const v = Engine.overlap(m, usual)
      if (v > bestValue) {
        bestValue = v
        best = m.id
      }
    }
    return best
  }
}

const RISK = /저려|저림|저리|마비|감각이|힘이 안|넘어졌|다쳤|사고|부었|붓고|열이|가슴이 답답|숨이/

/** 스트레칭을 권하면 안 되는 위험 신호 표현. 없으면 null. */
export function detectRisk(text: string | null | undefined): string | null {
  if (!text || !text.trim()) return null
  return text.match(RISK)?.[0] ?? null
}
