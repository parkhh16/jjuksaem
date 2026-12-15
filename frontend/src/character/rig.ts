import * as THREE from 'three'
import type { PoseDef } from './poses'

const DEG = Math.PI / 180
const FOOT_BONES = ['foot_l', 'foot_r', 'ball_l', 'ball_r']
const X_AXIS = new THREE.Vector3(1, 0, 0)
const BREATH_Q = new THREE.Quaternion()

/** 거울(좌우) 반사한 회전: (x, y, z, w) → (x, -y, -z, w) */
function mirrorQ(q: THREE.Quaternion) {
  return new THREE.Quaternion(q.x, -q.y, -q.z, q.w)
}

/**
 * 뼈대에 자세를 입힌다.
 * - 자세 값(모델 축 기준 회전)을 각 뼈의 로컬 회전으로 바꿔 목표로 두고, 매 프레임 부드럽게 따라간다.
 * - 발이 바닥에 붙어 있도록 몸 전체 높이를 맞춘다.
 * - 가만히 있을 때 숨 쉬듯 살짝 움직인다.
 */
export class Rig {
  private bones = new Map<string, THREE.Bone>()
  private restLocal = new Map<string, THREE.Quaternion>()
  private parentRestWorld = new Map<string, THREE.Quaternion>()
  private target = new Map<string, THREE.Quaternion>()
  /** 목표를 따라가는 현재 자세. 숨 쉬는 움직임은 여기에 쌓지 않고 그릴 때만 얹는다. */
  private current = new Map<string, THREE.Quaternion>()
  private restGround = 0
  private baseY: number
  private time = 0
  private root: THREE.Object3D

  constructor(root: THREE.Object3D) {
    this.root = root
    root.updateMatrixWorld(true)
    this.baseY = root.position.y
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone
        this.bones.set(b.name, b)
        this.restLocal.set(b.name, b.quaternion.clone())
        this.parentRestWorld.set(b.name, b.parent ? b.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion())
        this.target.set(b.name, b.quaternion.clone())
        this.current.set(b.name, b.quaternion.clone())
      }
    })
    this.restGround = this.lowestFoot()
  }

  bone(name: string) {
    return this.bones.get(name)
  }

  /** 자세 목표를 정한다. side가 R이면 _A를 오른쪽 뼈에 붙이고 회전을 거울에 비춘다. */
  setPose(pose: PoseDef, side: 'L' | 'R') {
    for (const [name, q] of this.restLocal) this.target.set(name, q.clone())
    for (const [key, [x, y, z]] of Object.entries(pose)) {
      let name = key
      if (key.endsWith('_A')) name = key.slice(0, -2) + (side === 'L' ? '_l' : '_r')
      else if (key.endsWith('_O')) name = key.slice(0, -2) + (side === 'L' ? '_r' : '_l')
      const rest = this.restLocal.get(name)
      const parentW = this.parentRestWorld.get(name)
      if (!rest || !parentW) continue
      let d = new THREE.Quaternion().setFromEuler(new THREE.Euler(x * DEG, y * DEG, z * DEG, 'ZYX'))
      if (side === 'R') d = mirrorQ(d)
      // 로컬 = 부모기준자세^-1 · D · 부모기준자세 · 기준로컬
      const local = parentW.clone().invert().multiply(d).multiply(parentW).multiply(rest)
      this.target.set(name, local)
    }
  }

  /** 목표 자세로 바로 바꾼다 (테스트, 스크린샷용) */
  snap() {
    for (const [name, q] of this.target) {
      this.current.get(name)!.copy(q)
      this.bones.get(name)!.quaternion.copy(q)
    }
    this.ground()
  }

  /** speed: 1초에 목표까지 가는 정도 (클수록 빠름) */
  update(dt: number, speed = 4, breathe = true) {
    this.time += dt
    const k = 1 - Math.exp(-speed * dt)
    for (const [name, q] of this.target) {
      const cur = this.current.get(name)!.slerp(q, k)
      this.bones.get(name)!.quaternion.copy(cur)
    }
    if (breathe) {
      // 가슴이 ±0.7도 정도 오르내린다. 매 프레임 현재 자세 위에 새로 얹으므로 쌓이지 않는다.
      const s = Math.sin(this.time * 1.6) * 0.012
      const spine = this.bones.get('spine_03')
      if (spine) spine.quaternion.multiply(BREATH_Q.setFromAxisAngle(X_AXIS, s))
    }
    this.ground()
  }

  private lowestFoot() {
    this.root.updateMatrixWorld(true)
    const v = new THREE.Vector3()
    let min = Infinity
    for (const n of FOOT_BONES) {
      const b = this.bones.get(n)
      if (b) min = Math.min(min, b.getWorldPosition(v).y)
    }
    return min
  }

  private ground() {
    const diff = this.restGround - this.lowestFoot()
    this.root.position.y += diff
    if (Math.abs(this.root.position.y - this.baseY) < 1e-5) this.root.position.y = this.baseY
    this.root.updateMatrixWorld(true)
  }
}
