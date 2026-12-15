import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, useState, type ComponentRef, type Ref, type RefObject } from 'react'
import * as THREE from 'three'
import { Character, type CharacterHandle, type PaintLayer } from './Character'

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>

const FOV = 32
/** 구도: 화면에 들어와야 하는 크기(m, 여유 포함)와 그 가운데 높이. 모델 키는 약 1.8m.
 *  동작 중에는 팔을 머리 위로 올리거나 옆으로 뻗으므로 더 넓게 잡는다. */
const FIT = {
  stand: { h: 2.05, w: 1.3, center: new THREE.Vector3(0, 0.92, 0) },
  move: { h: 2.4, w: 1.9, center: new THREE.Vector3(0, 1.05, 0) },
}
/** 살짝 위에서 내려다보는 각도 */
const ELEVATION = (9 * Math.PI) / 180
const FOCUS_DIST = 1.5

/**
 * 카메라 맞추기.
 * - 위(머리글)·아래(버튼과 서랍)에 가려지는 만큼을 빼고, 남은 칸 가운데에 몸 전체가 꽉 차게 거리와 화면 중심을 맞춘다.
 * - 방향 버튼(yaw)이나 칸 크기가 바뀌면 그 위치로 부드럽게 옮겨 간다. 사용자가 돌리거나 확대한 것은 그 사이에 건드리지 않는다.
 * - focus가 있으면 그 점으로 다가간다 (두 번 톡톡).
 */
function CameraRig({ yaw, nonce, posed, insetTop, insetBottom, focus, controls }: {
  yaw: number
  posed: boolean
  nonce: number
  insetTop: number
  insetBottom: number
  focus: THREE.Vector3 | null
  controls: RefObject<OrbitControlsImpl | null>
}) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera
  const size = useThree((st) => st.size)
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null)
  const first = useRef(true)

  // 가려지지 않는 칸의 가운데가 화면 중심이 되게 투영을 옮긴다
  useEffect(() => {
    camera.setViewOffset(size.width, size.height, 0, (insetBottom - insetTop) / 2, size.width, size.height)
    camera.updateProjectionMatrix()
  }, [camera, size.width, size.height, insetTop, insetBottom])

  useEffect(() => {
    const visible = Math.max(120, size.height - insetTop - insetBottom)
    const t = Math.tan((FOV * Math.PI) / 360)
    const fit = posed ? FIT.move : FIT.stand
    const dist = Math.max((fit.h * size.height) / visible / 2 / t, fit.w / 2 / (t * (size.width / size.height)))
    const r = (yaw * Math.PI) / 180
    const dir = new THREE.Vector3(Math.sin(r) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(r) * Math.cos(ELEVATION))
    goal.current = { pos: fit.center.clone().addScaledVector(dir, dist), target: fit.center.clone() }
    if (first.current) {
      first.current = false
      camera.position.copy(goal.current.pos)
      controls.current?.target.copy(fit.center)
      goal.current = null
    }
  }, [yaw, nonce, posed, insetTop, insetBottom, size.width, size.height, camera, controls])

  useEffect(() => {
    if (!focus || !controls.current) return
    const dir = camera.position.clone().sub(controls.current.target).normalize()
    const target = focus.clone()
    target.y = Math.min(1.75, Math.max(0.15, target.y))
    goal.current = { pos: target.clone().addScaledVector(dir, FOCUS_DIST), target }
  }, [focus, camera, controls])

  useFrame((_, dt) => {
    const g = goal.current
    const c = controls.current
    if (!g) return
    const k = 1 - Math.exp(-9 * Math.min(dt, 0.1))
    camera.position.lerp(g.pos, k)
    c?.target.lerp(g.target, k)
    c?.update()
    if (camera.position.distanceTo(g.pos) < 0.002 && (!c || c.target.distanceTo(g.target) < 0.002)) {
      camera.position.copy(g.pos)
      c?.target.copy(g.target)
      c?.update()
      goal.current = null
    }
  })
  return null
}

interface Props {
  pose: string | null
  side: 'L' | 'R'
  paintLayer: PaintLayer | null
  highlight: string[]
  yaw: number
  /** 동작을 하는 단계라 팔을 뻗어도 잘리지 않게 넓게 잡을지 (준비 카운트다운 동안에도 구도가 흔들리지 않게) */
  wide?: boolean
  /** 같은 방향 버튼을 다시 눌러도 원래 구도로 돌아오게 하는 값 */
  viewNonce?: number
  /** 화면 위·아래에서 다른 요소에 가려지는 높이 (px). 캐릭터는 그 사이 칸에 맞춘다 */
  insetTop?: number
  insetBottom?: number
  snap?: boolean
  onPaint?: () => void
  onReady?: () => void
  characterRef?: Ref<CharacterHandle>
}

/** 이 기기에서 3D(WebGL)를 그릴 수 있는지. 못 그리면 화면 전체가 멈추지 않게 안내만 띄운다. */
const WEBGL_OK = (() => {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
})()

export function Stage({ pose, side, paintLayer, highlight, yaw, wide, viewNonce = 0, insetTop = 0, insetBottom = 0, snap, onPaint, onReady, characterRef }: Props) {
  if (!WEBGL_OK) {
    return <div className="no3d">이 브라우저에서는 3D 캐릭터를 그릴 수 없어요.<br />다른 브라우저(크롬, 사파리)로 열어 주세요.</div>
  }
  return <Scene {...{ pose, side, paintLayer, highlight, yaw, wide, viewNonce, insetTop, insetBottom, snap, onPaint, onReady, characterRef }} />
}

function Scene({ pose, side, paintLayer, highlight, yaw, wide, viewNonce = 0, insetTop = 0, insetBottom = 0, snap, onPaint, onReady, characterRef }: Props) {
  const controls = useRef<OrbitControlsImpl | null>(null)
  // 두 번 톡톡 누른 곳. 방향이 바뀌면 원래 구도로 돌아간다
  const [focus, setFocus] = useState<{ point: THREE.Vector3; key: string } | null>(null)
  const viewKey = `${yaw}/${viewNonce}`
  return (
    <Canvas
      camera={{ fov: FOV, position: [0, 1.2, 6], near: 0.1, far: 50 }}
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#2f5bff']} />
      <hemisphereLight args={['#ffffff', '#6f7fc4', 2.1]} />
      <directionalLight position={[1.5, 3, 4]} intensity={2.2} />
      <directionalLight position={[-3, 1, -2]} intensity={1.0} color="#bfd0ff" />
      <mesh rotation-x={-Math.PI / 2} position-y={0.001}>
        <circleGeometry args={[0.42, 48]} />
        <meshBasicMaterial color="#244bd6" />
      </mesh>
      <Suspense fallback={null}>
        <Character
          ref={characterRef}
          pose={pose}
          side={side}
          paintLayer={paintLayer}
          highlight={highlight}
          snap={snap}
          onPaint={onPaint}
          onReady={onReady}
          onDoubleTap={(point) => setFocus({ point, key: viewKey })}
        />
      </Suspense>
      <OrbitControls
        ref={controls}
        enablePan={false}
        enableRotate={!paintLayer}
        minDistance={1.1}
        maxDistance={9}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI / 2 + 0.1}
      />
      <CameraRig
        yaw={yaw}
        nonce={viewNonce}
        posed={wide ?? (pose != null && pose !== 'idle')}
        insetTop={insetTop}
        insetBottom={insetBottom}
        focus={focus?.key === viewKey ? focus.point : null}
        controls={controls}
      />
    </Canvas>
  )
}
