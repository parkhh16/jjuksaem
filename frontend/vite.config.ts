import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// 개발 중에는 /api 요청을 로컬 백엔드(8080)로 넘긴다.
// --mode demo: 서버 없이 도는 체험판. 어느 경로에 올려도 되게 상대 경로로 만든다 (dist-demo/).
// 체험판은 출처가 없는(sandbox) 틀 안에서도 열리도록 script의 crossorigin 속성을 뺀다.
const noCrossorigin = { name: 'no-crossorigin', transformIndexHtml: (html: string) => html.replaceAll(' crossorigin', '') }

// 체험판을 올리는 곳(claude.ai 아티팩트)은 .glb 파일을 내주지 않는다.
// 같은 .glb 바이트를 base64로 담은 JSON(models/jjuksaem.json)을 낸다. 푸는 곳: src/character/model.ts
const glbAsJson: Plugin = {
  name: 'glb-as-json',
  generateBundle() {
    const glb = fs.readFileSync('public/models/jjuksaem.glb').toString('base64')
    this.emitFile({ type: 'asset', fileName: 'models/jjuksaem.json', source: JSON.stringify({ glb }) })
  },
}

export default defineConfig(({ mode }) => ({
  plugins: mode === 'demo' ? [react(), noCrossorigin, glbAsJson] : [react()],
  base: mode === 'demo' ? './' : '/',
  build: mode === 'demo' ? { outDir: 'dist-demo' } : {},
  server: { proxy: { '/api': 'http://localhost:8080' } },
  preview: { proxy: { '/api': 'http://localhost:8080' } },
}))
