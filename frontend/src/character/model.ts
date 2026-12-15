import { useGLTF } from '@react-three/drei'
import { use } from 'react'
import type * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// 보통은 .glb 파일을 그대로 읽는다.
// 체험판을 올리는 곳(claude.ai 아티팩트)은 .glb를 내주지 않고 data: 주소 요청도 막는다.
// 그래서 체험판은 같은 .glb 바이트를 base64로 담은 JSON(models/jjuksaem.json, vite.config.ts가 만든다)을 받아 메모리에서 푼다.
const DEMO = import.meta.env.MODE === 'demo'
const GLB_URL = import.meta.env.BASE_URL + 'models/jjuksaem.glb'
const DEMO_URL = import.meta.env.BASE_URL + 'models/jjuksaem.json'

let demoScene: Promise<THREE.Group> | null = null
function loadDemo(): Promise<THREE.Group> {
  demoScene ??= fetch(DEMO_URL)
    .then((r) => r.json() as Promise<{ glb: string }>)
    .then(({ glb }) => new GLTFLoader().parseAsync(Uint8Array.from(atob(glb), (c) => c.charCodeAt(0)).buffer, ''))
    .then((g) => g.scene)
  return demoScene
}

/** 캐릭터 모델 장면. 읽는 동안은 Suspense로 기다린다. */
export function useModelScene(): THREE.Group {
  // DEMO는 빌드 때 정해지는 값이라 훅 호출 순서가 바뀌지 않는다.
  return DEMO ? use(loadDemo()) : useGLTF(GLB_URL).scene
}

export function preloadModel() {
  if (DEMO) loadDemo()
  else useGLTF.preload(GLB_URL)
}
