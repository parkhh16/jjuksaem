// 동작 자세 데이터. 동작 하나 = 데이터 하나 (PLAN 3장 "동작 방식").
//
// 값의 뜻
// - 뼈 이름의 _A는 아픈 쪽, _O는 반대쪽. 데이터는 아픈 쪽이 왼쪽(L)인 경우로 쓰고,
//   오른쪽(R)이면 좌우를 바꾸고 회전을 거울에 비춘다.
// - [x, y, z]는 기준 자세(T자세)에서 더하는 회전(도). 축은 모델 기준:
//   x = 좌우축(앞으로 숙이기 +), y = 위아래축, z = 앞뒤축. 'ZYX' 순서로 x부터 돌린다.
// - 부모 뼈가 기준 자세일 때의 축으로 쓴다. 부모가 움직이면 자식도 따라간다.
// - 적지 않은 뼈는 IDLE 값을 쓴다.
// 동작은 프로토타입의 animationKey(서버 카탈로그 moves.animationKey)와 같은 이름을 쓴다.

export type Euler3 = [number, number, number]
export type PoseDef = Record<string, Euler3>

/** 서 있는 기본 자세: 팔을 내리고 팔꿈치를 살짝 굽힘 */
export const IDLE: PoseDef = {
  upperarm_A: [0, 0, -72],
  upperarm_O: [0, 0, 72],
  lowerarm_A: [0, -14, 0],
  lowerarm_O: [0, 14, 0],
  hand_A: [0, 0, -6],
  hand_O: [0, 0, 6],
}

const ARMS_HANG = { upperarm_A: [0, 0, -78], upperarm_O: [0, 0, 78] } satisfies PoseDef

export const POSES: Record<string, PoseDef> = {
  idle: {},

  // 목
  tiltAway: { neck_01: [0, 0, 14], Head: [0, 0, 16], clavicle_A: [0, 0, -4] },
  lookDown: { neck_01: [18, -14, 4], Head: [16, -12, 0] },
  headDown: { neck_01: [24, 0, 0], Head: [22, 0, 0] },
  chinTuck: { neck_01: [8, 0, 0], Head: [-14, 0, 0] },
  lookUp: { neck_01: [-16, -10, 0], Head: [-18, -14, 0] },
  shrug: { clavicle_A: [0, 0, 12], clavicle_O: [0, 0, -12], ...ARMS_HANG },

  // 어깨·가슴
  chestOpen: {
    upperarm_A: [0, 40, -35], upperarm_O: [0, -40, 35],
    lowerarm_A: [0, 0, 0], lowerarm_O: [0, 0, 0],
    spine_03: [-8, 0, 0], Head: [-6, 0, 0],
  },
  reachSide: {
    upperarm_A: [0, 0, 128], lowerarm_A: [0, -6, 0],
    spine_01: [0, 0, 7], spine_02: [0, 0, 9], spine_03: [0, 0, 8],
  },
  overhead: {
    upperarm_A: [180, 0, 108], lowerarm_A: [0, -135, 0],
    upperarm_O: [0, -60, 75], lowerarm_O: [0, 80, 0],
    spine_02: [0, 0, 6], spine_03: [0, 0, 6],
  },
  extRot: { upperarm_A: [-90, 0, -80], lowerarm_A: [0, -90, 0] },
  crossBody: {
    upperarm_A: [0, -125, 0], lowerarm_A: [0, 0, 0],
    upperarm_O: [0, 70, 20], lowerarm_O: [0, 75, 0],
  },
  behindBack: { upperarm_A: [90, 20, -70], lowerarm_A: [0, -100, 0] },
  hug: {
    upperarm_A: [0, -110, -10], lowerarm_A: [0, -60, 0],
    upperarm_O: [0, 110, 10], lowerarm_O: [0, 60, 0],
    spine_03: [10, 0, 0],
  },

  // 몸통
  catCow: {
    spine_01: [12, 0, 0], spine_02: [15, 0, 0], spine_03: [12, 0, 0], neck_01: [10, 0, 0],
    upperarm_A: [0, -80, -20], upperarm_O: [0, 80, 20], lowerarm_A: [0, 0, 0], lowerarm_O: [0, 0, 0],
    thigh_A: [-15, 0, 0], thigh_O: [-15, 0, 0], calf_A: [25, 0, 0], calf_O: [25, 0, 0],
  },
  bendFwd: {
    spine_01: [35, 0, 0], spine_02: [20, 0, 0], spine_03: [15, 0, 0], neck_01: [10, 0, 0],
    ...ARMS_HANG,
  },
  sideBend: {
    spine_01: [0, 0, 8], spine_02: [0, 0, 12], spine_03: [0, 0, 10],
    upperarm_A: [0, 0, 120], lowerarm_A: [0, 0, 40],
  },

  // 다리
  kneeHug: {
    thigh_A: [-100, 0, 0], calf_A: [110, 0, 0],
    upperarm_A: [0, -55, -62], lowerarm_A: [0, -95, 0],
    upperarm_O: [0, 55, 62], lowerarm_O: [0, 95, 0],
  },
  lunge: {
    thigh_A: [25, 0, 0], calf_A: [30, 0, 0],
    thigh_O: [-60, 0, 0], calf_O: [60, 0, 0],
    spine_02: [-5, 0, 0],
  },
  legBack: { thigh_A: [5, 0, 0], calf_A: [140, 0, 0], upperarm_A: [0, 25, -80], lowerarm_A: [0, 0, 0] },
  legCross: {
    thigh_A: [5, 0, -18], thigh_O: [0, 0, 3],
    spine_02: [0, 0, 8], upperarm_A: [0, 0, 125],
  },
  wideStance: {
    thigh_A: [0, 0, 25], thigh_O: [-10, 0, -30], calf_O: [30, 0, 0],
    upperarm_A: [0, -20, -60], upperarm_O: [0, 20, 60],
  },
  lean: {
    thigh_A: [20, 0, 0], thigh_O: [-25, 0, 0], calf_O: [30, 0, 0],
    spine_01: [12, 0, 0],
    upperarm_A: [0, -80, -10], upperarm_O: [0, 80, 10], lowerarm_A: [0, 0, 0], lowerarm_O: [0, 0, 0],
  },
  toePoint: { thigh_A: [-38, 0, 0], calf_A: [30, 0, 0], foot_A: [45, 0, 0] },
  ankleRoll: { thigh_A: [-38, 0, 0], calf_A: [30, 0, 0], foot_A: [10, 0, -30] },
  wristFlex: {
    upperarm_A: [0, -85, -5], lowerarm_A: [0, 0, 0], hand_A: [0, 0, -60],
    upperarm_O: [0, 70, 15], lowerarm_O: [0, 60, 0],
  },
}

/** 자세 이름을 모르면 기본 자세로 */
export function poseFor(key: string | null | undefined): PoseDef {
  return { ...IDLE, ...(key ? POSES[key] ?? {} : {}) }
}
