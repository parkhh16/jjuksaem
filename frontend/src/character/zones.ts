// 모델 표면의 정점마다 부위 ID(카탈로그 zones)를 정한다.
// 서버는 부위 ID만 알고, 어느 표면이 어느 부위인지는 프론트 모델 데이터가 정한다 (PLAN 3장 "부위 정의 위치").
//
// 기준 자세(T자세, 모델이 +z를 바라봄, 위가 +y, 모델의 왼쪽이 +x)에서
// 1) 정점을 가장 크게 움직이는 뼈로 몸 마디(몸통, 위팔, 허벅지 등)를 정하고
// 2) 마디 안에서의 위치(뼈 방향 비율, 높이)와 표면 방향(법선)으로 부위를 고른다.
// 값은 프로토타입 kb.js의 2D 부위 위치를 3D 몸에 옮기면서 화면을 보며 정했다. 전문가 검수 전.

export type Vec3 = [number, number, number]

export type Segment =
  | 'head' | 'neck' | 'torso' | 'upperarm' | 'lowerarm' | 'hand' | 'thigh' | 'calf' | 'foot'

/** 뼈 이름 → 몸 마디. 좌우는 x 부호로 따로 구한다. */
export function segmentOf(bone: string): Segment | null {
  if (bone === 'Head') return 'head'
  if (bone === 'neck_01') return 'neck'
  if (/^(root|pelvis|spine_0\d|clavicle_[lr])$/.test(bone)) return 'torso'
  if (/^upperarm_/.test(bone)) return 'upperarm'
  if (/^lowerarm_/.test(bone)) return 'lowerarm'
  if (/^(hand_|index_|middle_|ring_|pinky_|thumb_)/.test(bone)) return 'hand'
  if (/^thigh_/.test(bone)) return 'thigh'
  if (/^calf_/.test(bone)) return 'calf'
  if (/^(foot_|ball_)/.test(bone)) return 'foot'
  return null
}

/** 기준 자세에서의 관절 위치 (왼쪽 뼈 기준. 오른쪽은 x를 뒤집어 쓴다). */
export interface Landmarks {
  pelvis: Vec3
  neck: Vec3
  head: Vec3
  upperarm: Vec3
  lowerarm: Vec3
  hand: Vec3
  thigh: Vec3
  calf: Vec3
  foot: Vec3
  ball: Vec3
}

/** a→b 선분에 점 p를 내렸을 때의 비율 (0=a, 1=b). */
function along(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
  const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2]
  return (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / len2
}

const mirror = (v: Vec3, left: boolean): Vec3 => (left ? v : [-v[0], v[1], v[2]])

/**
 * 정점 하나의 부위 ID. 해당 없음(머리, 손가락, 발가락 등)은 null.
 * p: 기준 자세 위치, n: 기준 자세 법선(단위 벡터), seg: 몸 마디.
 */
export function zoneOf(p: Vec3, n: Vec3, seg: Segment, L: Landmarks): string | null {
  const left = p[0] >= 0
  const ax = Math.abs(p[0])
  // 바깥쪽: 몸 중심에서 멀어지는 방향
  const outward = left ? n[0] : -n[0]
  const front = n[2] > 0.35
  const back = n[2] < -0.35

  switch (seg) {
    case 'head':
      return null

    case 'neck': {
      if (n[2] > 0.15) return 'f_neck'
      if (ax < 0.03 && back) return 'b_neck'
      return 'b_neckSide'
    }

    case 'torso': {
      const shoulderX = Math.abs(L.upperarm[0])
      // 0 = 골반 관절 높이, 1 = 목 시작 높이
      const t = (p[1] - L.pelvis[1]) / (L.neck[1] - L.pelvis[1])
      const lateral = Math.abs(n[0]) > 0.6 && !front && !back

      // 어깨 윗면
      if (t > 0.88 && (n[1] > 0.45 || back) && ax > 0.05) return 'b_trap'
      if (t > 0.88 && front) return ax > 0.75 * shoulderX ? 'f_frontdelt' : 'f_chest'

      if (lateral) {
        if (t > 0.6) return n[2] >= 0 ? 'f_armpit' : 'b_armpitBack'
        if (t > 0.12) return n[2] >= -0.1 ? 'f_flank' : 'b_lowSide'
        return 'b_hipSide'
      }

      if (n[2] >= 0) {
        // 앞면 (front 또는 앞쪽으로 기운 옆면)
        if (t > 0.6) {
          if (ax > 0.85 * shoulderX) return 'f_frontdelt'
          if (ax > 0.7 * shoulderX && t < 0.8) return 'f_armpit'
          return 'f_chest'
        }
        if (t > 0.12) return outward > 0.45 ? 'f_flank' : 'f_abs'
        if (ax < 0.035 && t > 0) return 'f_abs'
        return outward > 0.55 ? 'b_hipSide' : 'f_hipfront'
      }

      // 뒷면
      if (t > 0.6) {
        if (ax < 0.045) return 'b_scapIn'
        if (ax > 0.75 * shoulderX || (outward > 0.45 && t < 0.85)) return 'b_armpitBack'
        if (t > 0.92) return 'b_trap'
        return 'b_scap'
      }
      if (t > 0.42) {
        if (ax < 0.05) return 'b_midback'
        if (outward > 0.45) return 'b_armpitBack'
        return 'b_scap'
      }
      if (t > 0.1) return ax < 0.055 ? 'b_lowback' : 'b_lowSide'
      return outward > 0.55 ? 'b_hipSide' : 'b_glute'
    }

    case 'upperarm': {
      const u = along(p, mirror(L.upperarm, left), mirror(L.lowerarm, left))
      const below = n[1] < -0.5
      if (u < 0.3) {
        if (below) return n[2] >= 0 ? 'f_armpit' : 'b_armpitBack'
        return n[2] >= 0 ? 'f_frontdelt' : 'b_rearDelt'
      }
      if (u > 0.88) return n[2] > 0 || below ? 'f_elbowIn' : 'f_elbowOut'
      if (below && u < 0.5) return n[2] >= 0 ? 'f_armpit' : 'b_armpitBack'
      return n[2] >= 0 ? 'f_bicep' : 'b_tricep'
    }

    case 'lowerarm': {
      const v = along(p, mirror(L.lowerarm, left), mirror(L.hand, left))
      if (v < 0.15) return n[2] > 0 || n[1] < -0.5 ? 'f_elbowIn' : 'f_elbowOut'
      if (v > 0.85) return 'f_wrist'
      return 'f_forearm'
    }

    case 'hand': {
      const h = along(p, mirror(L.hand, left), mirror(L.lowerarm, left))
      // 손목 쪽 조금만 손목으로 친다
      return h > -0.12 ? 'f_wrist' : null
    }

    case 'thigh': {
      const w = along(p, mirror(L.thigh, left), mirror(L.calf, left))
      const inner = outward < -0.5
      const outer = outward > 0.5
      if (w < 0.18) {
        if (back) return 'b_glute'
        if (outer) return 'b_hipSide'
        if (inner) return 'f_innerThigh'
        return 'f_hipfront'
      }
      if (w > 0.86) {
        if (back) return 'b_kneeBack'
        if (inner) return 'f_kneeIn'
        if (outer) return 'f_kneeOut'
        return 'f_knee'
      }
      if (back) return 'b_hamstring'
      if (inner) return 'f_innerThigh'
      if (outer) return 'f_outerThigh'
      return n[2] > 0 ? 'f_thigh' : 'b_hamstring'
    }

    case 'calf': {
      const c = along(p, mirror(L.calf, left), mirror(L.foot, left))
      if (c < 0.14) {
        if (back) return 'b_kneeBack'
        if (outward < -0.5) return 'f_kneeIn'
        if (outward > 0.5) return 'f_kneeOut'
        return 'f_knee'
      }
      if (c > 0.85) return n[2] < -0.2 ? 'b_heel' : 'f_ankle'
      return n[2] > 0.1 ? 'f_shin' : 'b_calf'
    }

    case 'foot': {
      if (n[2] < -0.3 || p[2] < mirror(L.foot, left)[2] - 0.02) return 'b_heel'
      const f = along(p, mirror(L.foot, left), mirror(L.ball, left))
      return f < 0.35 && n[1] > 0.2 ? 'f_ankle' : null
    }
  }
}

/**
 * 칠한 정도(정점별 0~1)를 부위별 비율로 바꾼다. 합이 1. 칠한 곳이 없으면 빈 객체.
 * area: 정점이 맡은 표면 넓이. 모델의 정점 밀도가 곳마다 달라서, 정점 수가 아니라 넓이로 센다.
 */
export function zoneRatios(paint: ArrayLike<number>, zones: (string | null)[], area?: ArrayLike<number>): Record<string, number> {
  const sum: Record<string, number> = {}
  let total = 0
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]
    const w = paint[i] * (area ? area[i] : 1)
    if (!z || w <= 0) continue
    sum[z] = (sum[z] ?? 0) + w
    total += w
  }
  if (total === 0) return {}
  const out: Record<string, number> = {}
  for (const [z, w] of Object.entries(sum)) {
    const r = w / total
    if (r >= 0.03) out[z] = Math.round(r * 1000) / 1000 // 3% 미만은 칠하다 스친 것으로 본다
  }
  return out
}

/** 칠한 쪽: 모델 왼쪽(+x)이 사용자 기준 왼쪽. 칠한 양이 더 많은 쪽. */
export function paintedSide(paint: ArrayLike<number>, xs: ArrayLike<number>): 'L' | 'R' | null {
  let l = 0
  let r = 0
  for (let i = 0; i < xs.length; i++) {
    if (paint[i] <= 0) continue
    if (xs[i] > 0.01) l += paint[i]
    else if (xs[i] < -0.01) r += paint[i]
  }
  if (l === 0 && r === 0) return null
  return l > r ? 'L' : 'R'
}

/** 정점마다 이웃 삼각형 넓이의 1/3을 더한 값 */
export function vertexAreas(pos: ArrayLike<number>, index: ArrayLike<number>, count: number): Float32Array {
  const out = new Float32Array(count)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
    const area = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2 / 3
    out[index[t]] += area
    out[index[t + 1]] += area
    out[index[t + 2]] += area
  }
  return out
}
