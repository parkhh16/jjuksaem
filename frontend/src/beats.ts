import { useEffect, useState } from 'react'

/**
 * 동작 박자. 1초에 하나씩 넘어간다.
 * ready: 준비 카운트다운(캐릭터 가만히), start: 시작 신호, hold: 동작 중(자세 유지), rest: 세트 사이 쉬기
 */
export interface Beat {
  phase: 'ready' | 'start' | 'hold' | 'rest'
  /** 화면에 보이는 숫자: 준비·쉬기는 남은 초, 동작 중은 남은 버티기 초 */
  count: number
  label: string
}

/** 캐릭터가 자세를 잡고 있어야 하는 박자인지 */
export const posing = (b: Beat | null) => b != null && (b.phase === 'start' || b.phase === 'hold')

const countdown = (n: number, phase: Beat['phase'], label: string): Beat[] =>
  Array.from({ length: n }, (_, i) => ({ phase, count: n - i, label }))

/** 확인 동작: 3·2·1 → 시작 → 4초 버티기 → 끝나면 "어땠어?" */
export const TEST_BEATS: Beat[] = [
  ...countdown(3, 'ready', '따라 할 준비'),
  { phase: 'start', count: 4, label: '시작! 캐릭터처럼' },
  ...countdown(3, 'hold', '그대로 버티기'),
]

/** 스트레칭 한 동작: 세트마다 (처음 3초 준비 / 그다음 5초 쉬기) → 시작 → 버티기 */
export function stretchBeats(holdSeconds: number, sets: number): Beat[] {
  const out: Beat[] = []
  for (let s = 1; s <= sets; s++) {
    out.push(...(s === 1 ? countdown(3, 'ready', '자세 준비') : countdown(5, 'rest', `쉬고 ${s}세트 준비`)))
    out.push({ phase: 'start', count: holdSeconds, label: `${s}세트 시작!` })
    out.push(...countdown(holdSeconds - 1, 'hold', `${s}/${sets}세트`))
  }
  return out
}

/**
 * key가 바뀌면 script를 처음부터 1초씩 진행한다. 끝나면 beat는 null, done은 true.
 * skip()은 남은 박자를 건너뛴다.
 */
export function useBeats(key: string | null, script: Beat[]) {
  const [at, setAt] = useState<{ key: string | null; i: number }>({ key, i: 0 })
  const i = at.key === key ? at.i : 0
  const done = key == null || i >= script.length
  useEffect(() => {
    if (done) return
    const t = setTimeout(() => setAt({ key, i: i + 1 }), 1000)
    return () => clearTimeout(t)
  }, [key, i, done])
  return {
    beat: done ? null : script[i],
    done,
    skip: () => setAt({ key, i: script.length }),
  }
}
