import { useEffect, useRef, useState } from 'react'
import type { CharacterHandle } from './character/Character'
import { Stage } from './character/Stage'

declare global {
  interface Window {
    ready?: boolean
    jj?: CharacterHandle | null
  }
}

/**
 * 화면 테스트·스크린샷용. ?debug=pose&key=overhead&side=L&yaw=0
 * zone=부위ID 를 주면 그 부위를 칠해서 보여준다.
 */
export function Debug() {
  const q = new URLSearchParams(location.search)
  const ref = useRef<CharacterHandle>(null)
  const side = (q.get('side') as 'L' | 'R') ?? 'L'
  const zone = q.get('zone')
  // live=자세1,자세2,… 이면 바로 바꾸지 않고 2.4초마다 다음 자세로 부드럽게 옮겨 간다 (움직임 확인용)
  const live = q.get('live')?.split(',') ?? null
  const [li, setLi] = useState(0)
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => setLi((i) => (i + 1) % live.length), 2400)
    return () => clearInterval(t)
  }, [live?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Stage
        pose={live ? live[li] : q.get('key')}
        side={side}
        paintLayer={null}
        highlight={q.get('hl')?.split(',') ?? []}
        yaw={Number(q.get('yaw') ?? 0)}
        snap={!live}
        characterRef={ref}
        onReady={() => {
          window.jj = ref.current
          if (q.has('map')) ref.current?.showZoneMap()
          if (zone) zone.split(',').forEach((z) => ref.current?.paintZone('usual', z, side))
          requestAnimationFrame(() => requestAnimationFrame(() => (window.ready = true)))
        }}
      />
      <div style={{ position: 'absolute', top: 6, left: 8, color: '#fff', font: '600 14px sans-serif' }}>
        {live ? live[li] : q.get('key') ?? zone ?? ''}
      </div>
    </div>
  )
}
