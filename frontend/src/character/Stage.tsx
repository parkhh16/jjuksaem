import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useRef, type ComponentRef, type Ref, type RefObject } from 'react'
import { Character, type CharacterHandle, type PaintLayer } from './Character'

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>

const TARGET: [number, number, number] = [0, 0.9, 0]
const DIST = 4.1

/** 카메라를 정해진 방향으로 돌린다. yaw: 0 앞, 90 모델의 왼쪽, 180 뒤, -90 오른쪽 */
function CameraYaw({ yaw, controls }: { yaw: number; controls: RefObject<OrbitControlsImpl | null> }) {
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const r = (yaw * Math.PI) / 180
    camera.position.set(TARGET[0] + Math.sin(r) * DIST, TARGET[1] + 0.1, TARGET[2] + Math.cos(r) * DIST)
    camera.lookAt(...TARGET)
    controls.current?.target.set(...TARGET)
    controls.current?.update()
  }, [yaw, camera, controls])
  return null
}

interface Props {
  pose: string | null
  side: 'L' | 'R'
  paintLayer: PaintLayer | null
  highlight: string[]
  yaw: number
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

export function Stage({ pose, side, paintLayer, highlight, yaw, snap, onPaint, onReady, characterRef }: Props) {
  if (!WEBGL_OK) {
    return <div className="no3d">이 브라우저에서는 3D 캐릭터를 그릴 수 없어요.<br />다른 브라우저(크롬, 사파리)로 열어 주세요.</div>
  }
  const controls = useRef<OrbitControlsImpl | null>(null)
  return (
    <Canvas
      camera={{ fov: 32, position: [0, TARGET[1] + 0.1, DIST], near: 0.1, far: 50 }}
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
        />
      </Suspense>
      <OrbitControls
        ref={controls}
        target={TARGET}
        enablePan={false}
        enableRotate={!paintLayer}
        minDistance={1.4}
        maxDistance={5}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI / 2 + 0.1}
      />
      <CameraYaw yaw={yaw} controls={controls} />
    </Canvas>
  )
}
