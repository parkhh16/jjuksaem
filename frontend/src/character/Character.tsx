import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { preloadModel, useModelScene } from './model'
import { poseFor } from './poses'
import { Rig } from './rig'
import { paintedSide, segmentOf, vertexAreas, zoneOf, zoneRatios, type Landmarks, type Vec3 } from './zones'

export type PaintLayer = 'usual' | 'felt'

const WHITE = new THREE.Color('#f3f5ff')
const LAYER_COLOR: Record<PaintLayer, THREE.Color> = {
  usual: new THREE.Color('#ff5a5f'), // 평소 아픈 곳
  felt: new THREE.Color('#ffc928'), // 확인 동작 중 당긴 곳
}
const TARGET_COLOR = new THREE.Color('#38d9a9') // 스트레칭 중 늘어나는 곳
const BRUSH = 0.045 // 붓 반지름 (m)

export interface CharacterHandle {
  clear(layer: PaintLayer): void
  ratios(layer: PaintLayer): Record<string, number>
  side(layer: PaintLayer): 'L' | 'R' | null
  /** 테스트용: 부위 ID 하나를 통째로 칠한다 */
  paintZone(layer: PaintLayer, zoneId: string, side: 'L' | 'R'): void
  /** 디버그용: 정점별 부위 */
  zones(): (string | null)[]
  /** 디버그용: 모든 부위를 다른 색으로 칠해 경계를 본다 */
  showZoneMap(): void
  /** 테스트용: 지금 강조 중인 정점 수 */
  highlightedCount(): number
  /** 테스트용: 지금 자세에서 부위 중심이 화면(캔버스) 어디에 보이는지. 카메라 쪽을 향한 정점만 쓴다. */
  screenPoint(zoneId: string, side: 'L' | 'R'): { x: number; y: number } | null
}

interface Props {
  pose: string | null
  side: 'L' | 'R'
  paintLayer: PaintLayer | null // null이면 칠하기 꺼짐
  highlight: string[] // 강조할 부위 ID (아픈 쪽만)
  snap?: boolean // 자세를 바로 적용 (스크린샷용)
  onPaint?: () => void
  onReady?: () => void
  /** 돌리기 상태에서 몸을 두 번 톡톡 누른 곳 (확대용) */
  onDoubleTap?: (point: THREE.Vector3) => void
  ref?: Ref<CharacterHandle>
}

export function Character({ pose, side, paintLayer, highlight, snap, onPaint, onReady, onDoubleTap, ref }: Props) {
  const scene = useModelScene()

  // 모델 준비: 몸 메시, 부위, 칠하기용 색 버퍼. 모델이 바뀌지 않으니 한 번만.
  const setup = useMemo(() => {
    let body: THREE.SkinnedMesh | null = null
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) {
        m.frustumCulled = false
        const mat = m.material as THREE.MeshStandardMaterial
        if (mat.name === 'Body') body = m
      }
    })
    if (!body) throw new Error('몸 메시를 찾지 못했어요')
    const mesh = body as THREE.SkinnedMesh
    scene.updateMatrixWorld(true)

    const geo = mesh.geometry
    const count = geo.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) WHITE.toArray(colors, i * 3)
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
    mat.vertexColors = true
    mat.color.set('#ffffff')
    mat.roughness = 0.65
    mesh.material = mat

    // 기준 자세의 관절 위치
    const bonePos = (n: string): Vec3 => {
      const b = mesh.skeleton.getBoneByName(n)
      if (!b) throw new Error(`뼈 ${n} 없음`)
      return b.getWorldPosition(new THREE.Vector3()).toArray() as Vec3
    }
    const L: Landmarks = {
      pelvis: bonePos('thigh_l').map((v, i) => (i === 0 ? 0 : v)) as Vec3,
      neck: bonePos('neck_01'),
      head: bonePos('Head'),
      upperarm: bonePos('upperarm_l'),
      lowerarm: bonePos('lowerarm_l'),
      hand: bonePos('hand_l'),
      thigh: bonePos('thigh_l'),
      calf: bonePos('calf_l'),
      foot: bonePos('foot_l'),
      ball: bonePos('ball_l'),
    }

    // 정점별 부위
    const skinIndex = geo.attributes.skinIndex
    const skinWeight = geo.attributes.skinWeight
    const normal = geo.attributes.normal
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
    const zones: (string | null)[] = new Array(count)
    const xs = new Float32Array(count)
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, p)
      mesh.localToWorld(p)
      n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize()
      let best = -1
      let bestW = 0
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k)
        if (w > bestW) {
          bestW = w
          best = skinIndex.getComponent(i, k)
        }
      }
      const seg = best >= 0 ? segmentOf(mesh.skeleton.bones[best].name) : null
      zones[i] = seg ? zoneOf(p.toArray() as Vec3, n.toArray() as Vec3, seg, L) : null
      xs[i] = p.x
    }

    const area = vertexAreas(geo.attributes.position.array, geo.index!.array, count)
    const rig = new Rig(scene)
    return {
      mesh,
      zones,
      xs,
      area,
      rig,
      paint: { usual: new Float32Array(count), felt: new Float32Array(count) } as Record<PaintLayer, Float32Array>,
    }
  }, [scene])

  const { mesh, zones, xs, area, rig, paint } = setup
  const camera = useThree((st) => st.camera)
  const size = useThree((st) => st.size)
  const highlightSet = useMemo(() => new Set(highlight), [highlight])
  const highlightSide = side === 'L' ? 1 : -1
  // 바깥(테스트, 이전 렌더의 핸들)에서 불러도 지금 값을 보도록 ref에 둔다
  const hl = useRef({ set: highlightSet, side: highlightSide })
  hl.current = { set: highlightSet, side: highlightSide }
  const painting = useRef(false)
  const readyFired = useRef(false)

  const recolor = (pulse: number) => {
    const attr = mesh.geometry.attributes.color as THREE.BufferAttribute
    const arr = attr.array as Float32Array
    const c = new THREE.Color()
    for (let i = 0; i < zones.length; i++) {
      c.copy(WHITE)
      const z = zones[i]
      // 스트레칭 중에는 늘어나는 곳 강조가 주인공이라 칠한 색은 옅게 깐다
      const { set: hset, side: hside } = hl.current
      const dim = hset.size > 0 ? 0.35 : 1
      if (paint.usual[i] > 0) c.lerp(LAYER_COLOR.usual, Math.min(1, paint.usual[i]) * dim)
      if (paint.felt[i] > 0) c.lerp(LAYER_COLOR.felt, Math.min(1, paint.felt[i]) * dim)
      if (z && hset.has(z) && Math.sign(xs[i]) === hside) c.lerp(TARGET_COLOR, 0.55 + 0.4 * pulse)
      c.toArray(arr, i * 3)
    }
    attr.needsUpdate = true
  }

  useImperativeHandle(ref, () => ({
    clear(layer) {
      paint[layer].fill(0)
      recolor(0)
    },
    ratios: (layer) => zoneRatios(paint[layer], zones, area),
    side: (layer) => paintedSide(paint[layer], xs),
    paintZone(layer, zoneId, s) {
      const sign = s === 'L' ? 1 : -1
      zones.forEach((z, i) => {
        if (z === zoneId && Math.sign(xs[i]) === sign) paint[layer][i] = 1
      })
      recolor(0)
      onPaint?.()
    },
    zones: () => zones,
    screenPoint(zoneId, s) {
      const sign = s === 'L' ? 1 : -1
      const sum = new THREE.Vector3()
      const p = new THREE.Vector3()
      let n = 0
      zones.forEach((z, i) => {
        if (z !== zoneId || Math.sign(xs[i]) !== sign) return
        mesh.getVertexPosition(i, p)
        mesh.localToWorld(p)
        sum.add(p)
        n++
      })
      if (!n) return null
      sum.divideScalar(n).project(camera)
      return { x: ((sum.x + 1) / 2) * size.width, y: ((1 - sum.y) / 2) * size.height }
    },
    highlightedCount: () =>
      zones.filter((z, i) => z && hl.current.set.has(z) && Math.sign(xs[i]) === hl.current.side).length,
    showZoneMap() {
      const ids = [...new Set(zones.filter(Boolean))].sort() as string[]
      const attr = mesh.geometry.attributes.color as THREE.BufferAttribute
      const c = new THREE.Color()
      zones.forEach((z, i) => {
        if (!z) c.set('#9aa0b5')
        else c.setHSL(((ids.indexOf(z) * 0.381966) % 1), 0.75, xs[i] > 0 ? 0.55 : 0.45)
        c.toArray(attr.array as Float32Array, i * 3)
      })
      attr.needsUpdate = true
    },
  }))

  useEffect(() => {
    rig.setPose(poseFor(pose), side)
    if (snap) rig.snap()
  }, [rig, pose, side, snap])

  useEffect(() => recolor(0), [highlightSet, highlightSide]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((state, dt) => {
    if (!snap) rig.update(Math.min(dt, 0.1))
    if (highlightSet.size > 0) recolor((Math.sin(state.clock.elapsedTime * 3) + 1) / 2)
    if (!readyFired.current) {
      readyFired.current = true
      onReady?.()
    }
  })

  const brush = (point: THREE.Vector3) => {
    if (!paintLayer) return
    const arr = paint[paintLayer]
    const p = new THREE.Vector3()
    let changed = false
    for (let i = 0; i < zones.length; i++) {
      mesh.getVertexPosition(i, p)
      mesh.localToWorld(p)
      const d = p.distanceTo(point)
      if (d < BRUSH) {
        const v = Math.min(1, arr[i] + (1 - d / BRUSH) * 0.9)
        if (v > arr[i]) {
          arr[i] = v
          changed = true
        }
      }
    }
    if (changed) {
      recolor(0)
      onPaint?.()
    }
  }

  // 화면에 닿아 있는 손가락 수. 두 손가락이면 확대하는 중이라 칠하지 않는다.
  const gl = useThree((st) => st.gl)
  const touches = useRef(new Set<number>())
  useEffect(() => {
    const el = gl.domElement
    const down = (e: PointerEvent) => {
      touches.current.add(e.pointerId)
      if (touches.current.size > 1) painting.current = false
    }
    const up = (e: PointerEvent) => touches.current.delete(e.pointerId)
    el.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])
  const lastTap = useRef({ t: 0, x: 0, y: 0 })

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.object !== mesh) return
    if (!paintLayer) {
      const now = performance.now()
      const t = lastTap.current
      if (now - t.t < 320 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 30) {
        lastTap.current = { t: 0, x: 0, y: 0 }
        onDoubleTap?.(e.point.clone())
      } else {
        lastTap.current = { t: now, x: e.clientX, y: e.clientY }
      }
      return
    }
    if (touches.current.size > 1) return
    e.stopPropagation()
    painting.current = true
    brush(e.point)
  }
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!painting.current || e.object !== mesh || touches.current.size > 1) return
    e.stopPropagation()
    brush(e.point)
  }
  const onUp = () => {
    painting.current = false
  }

  return (
    <primitive
      object={scene}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerLeave={onUp}
    />
  )
}

preloadModel()
