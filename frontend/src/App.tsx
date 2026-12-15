import { useEffect, useRef, useState } from 'react'
import { api, ApiError, DEMO, type Assessment, type Conclusion, type Side, type TestResponse } from './api'
import type { CharacterHandle, PaintLayer } from './character/Character'
import { Stage } from './character/Stage'
import './App.css'

type Step =
  | { kind: 'paint' }
  | { kind: 'test'; a: Assessment }
  | { kind: 'testPaint'; a: Assessment }
  | { kind: 'flagged'; reason: string }
  | { kind: 'result'; c: Conclusion; side: Side }
  | { kind: 'routine'; c: Conclusion; side: Side; index: number }
  | { kind: 'done'; c: Conclusion }

const VIEWS: { label: string; yaw: number }[] = [
  { label: '앞', yaw: 0 },
  { label: '오른쪽', yaw: -90 },
  { label: '뒤', yaw: 180 },
  { label: '왼쪽', yaw: 90 },
]

const pct = (v: number) => `${Math.round(v * 100)}%`

export default function App() {
  const ch = useRef<CharacterHandle>(null)
  const [step, setStep] = useState<Step>({ kind: 'paint' })
  const [mode, setMode] = useState<'rotate' | 'paint'>('paint')
  const [yaw, setYaw] = useState(0)
  const [painted, setPainted] = useState(0) // 칠한 횟수 (버튼 활성화용)
  const [side, setSide] = useState<Side>('R')
  const [sideTouched, setSideTouched] = useState(false)
  const [pain, setPain] = useState(4)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 결론의 targetZones는 부위 이름으로 온다. 캐릭터 강조에는 부위 ID가 필요해 카탈로그로 바꾼다.
  const [zoneIdByName, setZoneIdByName] = useState<Record<string, string>>({})

  useEffect(() => {
    api
      .catalog()
      .then((c) => setZoneIdByName(Object.fromEntries(c.zones.map((z) => [z.name, z.id]))))
      .catch(() => setError('서버에 연결하지 못했어요. 잠시 뒤 다시 열어 주세요.'))
  }, [])

  const layer: PaintLayer | null =
    mode !== 'paint' ? null : step.kind === 'paint' ? 'usual' : step.kind === 'testPaint' ? 'felt' : null

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '알 수 없는 오류가 났어요.')
    } finally {
      setBusy(false)
    }
  }

  const onPaint = () => {
    setPainted((n) => n + 1)
    if (step.kind === 'paint' && !sideTouched) {
      const s = ch.current?.side('usual')
      if (s) setSide(s)
    }
  }

  const start = () =>
    run(async () => {
      const ratios = ch.current!.ratios('usual')
      const a = await api.start(ratios, side, pain, text.trim() || undefined)
      afterAssessment(a)
    })

  const afterAssessment = async (a: Assessment) => {
    if (a.status === 'FLAGGED') {
      setStep({ kind: 'flagged', reason: a.flagReason ?? '' })
      return
    }
    if (a.nextTest) {
      ch.current?.clear('felt')
      setMode('rotate')
      setStep({ kind: 'test', a })
      return
    }
    const c = await api.conclude(a.id)
    setMode('rotate')
    setStep({ kind: 'result', c, side: a.side })
  }

  const answer = (a: Assessment, response: TestResponse) =>
    run(async () => {
      const ratios = response === 'FELT' ? ch.current!.ratios('felt') : undefined
      const next = await api.testResult(a.id, a.nextTest!.moveId, response, ratios)
      await afterAssessment(next)
    })

  // 확인 동작을 건너뛰고 지금까지의 결과로 결론을 받는다
  const skip = (a: Assessment) =>
    run(async () => {
      const c = await api.conclude(a.id)
      setMode('rotate')
      setStep({ kind: 'result', c, side: a.side })
    })

  const reset = () => {
    ch.current?.clear('usual')
    ch.current?.clear('felt')
    setPainted(0)
    setSideTouched(false)
    setText('')
    setMode('paint')
    setYaw(0)
    setError(null)
    setStep({ kind: 'paint' })
  }

  // 캐릭터 자세·강조 부위
  let pose: string | null = null
  let highlight: string[] = []
  let poseSide: Side = side
  if (step.kind === 'test' || step.kind === 'testPaint') {
    pose = step.a.nextTest?.animationKey ?? null
    poseSide = step.a.side
  } else if (step.kind === 'routine') {
    const r = step.c.routine[step.index]
    pose = r.animationKey
    highlight = r.targetZones.map((n) => zoneIdByName[n] ?? n)
    poseSide = step.side
  } else if (step.kind === 'result') {
    poseSide = step.side
  }

  const hasUsual = painted > 0 && Object.keys(ch.current?.ratios('usual') ?? {}).length > 0
  const hasFelt = painted > 0 && Object.keys(ch.current?.ratios('felt') ?? {}).length > 0
  const canPaint = step.kind === 'paint' || step.kind === 'testPaint'

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>쭉쌤</h1>
          <p>어디가 아파? 쭉쌤한테 말해봐</p>
        </div>
        {DEMO && <span className="demo" title="서버 없이 브라우저 안에서 같은 규칙으로 계산해요. 기록은 저장되지 않아요.">체험판</span>}
      </header>

      <section className="stage">
        <Stage
          characterRef={ch}
          pose={pose}
          side={poseSide}
          paintLayer={layer}
          highlight={highlight}
          yaw={yaw}
          onPaint={onPaint}
          onReady={() => {
            // 화면 테스트(tests/e2e_test.py)가 부위 위치를 찾을 때 쓴다
            window.jj = ch.current
          }}
        />
        {canPaint && (
          <div className="hint">
            {mode === 'paint'
              ? step.kind === 'paint'
                ? '아픈 곳을 손가락으로 칠해줘'
                : '당긴 곳을 노란색으로 칠해줘'
              : '드래그해서 돌려 봐. 두 손가락으로 확대'}
          </div>
        )}
        <div className="tools">
          {canPaint && (
            <div className="seg">
              <button className={mode === 'paint' ? 'on' : ''} onClick={() => setMode('paint')}>
                칠하기
              </button>
              <button className={mode === 'rotate' ? 'on' : ''} onClick={() => setMode('rotate')}>
                돌리기
              </button>
            </div>
          )}
          <div className="seg">
            {VIEWS.map((v) => (
              <button key={v.label} className={yaw === v.yaw ? 'on' : ''} onClick={() => setYaw(v.yaw)}>
                {v.label}
              </button>
            ))}
          </div>
          {canPaint && (
            <button
              className="ghost"
              onClick={() => {
                ch.current?.clear(step.kind === 'paint' ? 'usual' : 'felt')
                setPainted((n) => n + 1)
              }}
            >
              지우기
            </button>
          )}
        </div>
      </section>

      <section className="panel">
        {error && <div className="error">{error}</div>}

        {step.kind === 'paint' && (
          <>
            <Bubble>아픈 곳을 캐릭터에 칠해줘. 앞·옆·뒤로 돌려 가면서 칠해도 돼.</Bubble>
            <div className="field">
              <span>아픈 쪽</span>
              <div className="seg">
                {(['L', 'R'] as Side[]).map((s) => (
                  <button
                    key={s}
                    className={side === s ? 'on' : ''}
                    onClick={() => {
                      setSide(s)
                      setSideTouched(true)
                    }}
                  >
                    {s === 'L' ? '왼쪽' : '오른쪽'}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span>지금 통증 {pain}/10</span>
              <input type="range" min={0} max={10} value={pain} onChange={(e) => setPain(Number(e.target.value))} />
            </label>
            <input
              className="text"
              placeholder="말로 덧붙이기 (선택) 예: 컴퓨터 오래 하면 더 땡겨"
              value={text}
              maxLength={500}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="primary" disabled={!hasUsual || busy} onClick={start}>
              {busy ? '살펴보는 중…' : hasUsual ? '쭉쌤, 봐 줘' : '먼저 아픈 곳을 칠해줘'}
            </button>
          </>
        )}

        {(step.kind === 'test' || step.kind === 'testPaint') && step.a.nextTest && (
          <>
            <Candidates items={step.a.candidates.map((c) => ({ id: c.muscleId, name: c.name, share: c.share }))} />
            <Bubble>
              <b>확인 동작 {step.a.tests.length + 1}: {step.a.nextTest.name}</b>
              <br />
              {step.a.nextTest.guide}
              <br />
              캐릭터처럼 천천히 따라 해 봐.
            </Bubble>
            {step.kind === 'test' ? (
              <div className="choices">
                <button
                  onClick={() => {
                    setMode('paint')
                    setStep({ kind: 'testPaint', a: step.a })
                  }}
                  disabled={busy}
                >
                  당기는 곳 있어
                </button>
                <button onClick={() => answer(step.a, 'NONE')} disabled={busy}>
                  아무 느낌 없어
                </button>
                <button className="warn" onClick={() => answer(step.a, 'HURT')} disabled={busy}>
                  아파서 못 하겠어
                </button>
                <button className="link" onClick={() => skip(step.a)} disabled={busy}>
                  바로 스트레칭 할래
                </button>
              </div>
            ) : (
              <div className="choices">
                <button className="primary" disabled={!hasFelt || busy} onClick={() => answer(step.a, 'FELT')}>
                  {hasFelt ? '다 칠했어' : '당긴 곳을 칠해줘'}
                </button>
                <button
                  onClick={() => {
                    ch.current?.clear('felt')
                    setMode('rotate')
                    setStep({ kind: 'test', a: step.a })
                  }}
                >
                  뒤로
                </button>
              </div>
            )}
          </>
        )}

        {step.kind === 'flagged' && (
          <>
            <div className="alert">
              <b>지금은 스트레칭보다 진료가 먼저예요.</b>
              <p>
                저림, 마비, 다친 뒤 생긴 통증 같은 신호는 근육 문제가 아닐 수 있어요. 스트레칭을 권하지 않고, 병원에서
                확인받기를 권해요.
              </p>
              {step.reason && <p className="muted">감지한 표현: {step.reason}</p>}
            </div>
            <button className="primary" onClick={reset}>
              처음으로
            </button>
          </>
        )}

        {step.kind === 'result' && <Result c={step.c} onStart={() => setStep({ kind: 'routine', c: step.c, side: step.side, index: 0 })} onReset={reset} />}

        {step.kind === 'routine' && (
          <Player
            key={step.index}
            c={step.c}
            index={step.index}
            onNext={() =>
              step.index + 1 < step.c.routine.length
                ? setStep({ ...step, index: step.index + 1 })
                : setStep({ kind: 'done', c: step.c })
            }
            onStop={() => setStep({ kind: 'done', c: step.c })}
          />
        )}

        {step.kind === 'done' && (
          <>
            <Bubble>수고했어! 오늘은 여기까지. 스트레칭 중에 저리거나 찌릿했다면 쉬고, 계속되면 진료를 받아 봐.</Bubble>
            <button className="primary" onClick={reset}>
              처음으로
            </button>
          </>
        )}

        <p className="foot">
          진단이 아니에요. 근육 데이터는 일반 해부학 지식으로 만든 샘플이고 전문가 검수 전이에요. 저림·마비·다친 뒤 통증은
          병원 먼저.
        </p>
      </section>
    </div>
  )
}

function Bubble({ children }: { children: React.ReactNode }) {
  return <div className="bubble">{children}</div>
}

function Candidates({ items }: { items: { id: string; name: string; share: number }[] }) {
  return (
    <div className="cands">
      <div className="label">의심되는 근육</div>
      {items.slice(0, 3).map((c) => (
        <div key={c.id} className="cand">
          <span>{c.name}</span>
          <div className="bar">
            <i style={{ width: pct(c.share) }} />
          </div>
          <em>{pct(c.share)}</em>
        </div>
      ))}
    </div>
  )
}

function Result({ c, onStart, onReset }: { c: Conclusion; onStart: () => void; onReset: () => void }) {
  return (
    <>
      {c.unsure || !c.topMuscle ? (
        <Bubble>확인 동작으로 뚜렷한 근육을 찾지 못했어. 아래는 칠한 곳을 바탕으로 한 가벼운 스트레칭이야.</Bubble>
      ) : (
        <Bubble>
          <b>{c.topMuscle.name}</b>이(가) 가장 의심돼. 진단은 아니고, 칠한 곳과 확인 동작 반응으로 추정한 거야.
        </Bubble>
      )}
      <Candidates items={c.candidates} />
      <div className="card">
        <div className="label">근거</div>
        <p>평소 아픈 곳: {c.evidence.usualZones.join(', ')}</p>
        {c.evidence.tests.map((t, i) => (
          <p key={i}>
            {t.moveName}: {t.response === 'FELT' ? `당김 (${t.zones.join(', ')})` : t.response === 'NONE' ? '느낌 없음' : '아파서 못 함'}
          </p>
        ))}
      </div>
      <div className="card">
        <div className="label">강도 {c.intensity.level}/5</div>
        <p>{c.intensity.guide}</p>
        {c.intensity.cautions.map((t) => (
          <p key={t} className="muted">
            · {t}
          </p>
        ))}
      </div>
      <div className="card">
        <div className="label">추천 스트레칭</div>
        {c.routine.map((r) => (
          <p key={r.order}>
            {r.order}. {r.name} — {r.holdSeconds}초 × {r.sets}세트
          </p>
        ))}
      </div>
      <div className="choices">
        <button className="primary" onClick={onStart} disabled={c.routine.length === 0}>
          같이 시작하기
        </button>
        <button onClick={onReset}>처음으로</button>
      </div>
    </>
  )
}

/** 스트레칭 한 동작: 세트마다 holdSeconds 동안 버티고 쉰다. */
function Player({ c, index, onNext, onStop }: { c: Conclusion; index: number; onNext: () => void; onStop: () => void }) {
  const r = c.routine[index]
  const [set, setSet] = useState(1)
  const [left, setLeft] = useState(r.holdSeconds)

  useEffect(() => {
    if (left <= 0) {
      if (set < r.sets) {
        const t = setTimeout(() => {
          setSet(set + 1)
          setLeft(r.holdSeconds)
        }, 1500)
        return () => clearTimeout(t)
      }
      return
    }
    const t = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(t)
  }, [left, set, r.sets, r.holdSeconds])

  const finished = left <= 0 && set >= r.sets
  const cue = left <= 0 ? (finished ? '좋아, 잘했어!' : '잠깐 풀고 다시') : left <= 3 ? `${left}… 조금만 더` : '천천히 숨 쉬면서 버텨'

  return (
    <>
      <div className="player">
        <div className="pname">
          {index + 1}/{c.routine.length} · {r.name}
        </div>
        <div className="timer">{Math.max(left, 0)}</div>
        <div className="cue">{cue}</div>
        <div className="muted">
          세트 {set}/{r.sets} · 지금 푸는 곳: {r.targetMuscleName}
        </div>
      </div>
      <Bubble>{r.guide}</Bubble>
      <div className="choices">
        <button className="primary" onClick={onNext}>
          {index + 1 < c.routine.length ? '다음 동작' : '마치기'}
        </button>
        <button className="warn" onClick={onStop}>
          아파서 그만할래
        </button>
      </div>
    </>
  )
}
