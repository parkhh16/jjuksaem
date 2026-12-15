import { useEffect, useRef, useState } from 'react'
import { api, ApiError, DEMO, type Assessment, type Conclusion, type Side, type TestResponse } from './api'
import type { CharacterHandle, PaintLayer } from './character/Character'
import { Stage } from './character/Stage'
import { posing, stretchBeats, TEST_BEATS, useBeats, type Beat } from './beats'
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
  const [viewNonce, setViewNonce] = useState(0)
  const [sheetOverride, setSheetOverride] = useState<{ key: string; open: boolean } | null>(null)
  // 캐릭터를 가리는 위(머리글)·아래(방향 버튼과 서랍) 높이. 카메라가 그 사이 칸에 몸을 맞춘다
  const appRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const [insets, setInsets] = useState({ top: 0, bottom: 0 })
  useEffect(() => {
    const measure = () => {
      const app = appRef.current?.getBoundingClientRect()
      const top = topRef.current?.getBoundingClientRect()
      const dock = dockRef.current?.getBoundingClientRect()
      if (!app || !top || !dock) return
      const next = { top: Math.round(top.bottom - app.top), bottom: Math.round(app.bottom - dock.top) }
      setInsets((p) => (p.top === next.top && p.bottom === next.bottom ? p : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    for (const el of [appRef.current, topRef.current, dockRef.current]) if (el) ro.observe(el)
    return () => ro.disconnect()
  }, [])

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
    setViewNonce((n) => n + 1)
    setError(null)
    setStep({ kind: 'paint' })
  }

  // 동작 박자: 확인 동작과 스트레칭은 3·2·1 준비 → 시작 → 동작 중 → 끝으로 진행한다
  const beatKey =
    step.kind === 'test' || step.kind === 'testPaint'
      ? `test-${step.a.id}-${step.a.tests.length}`
      : step.kind === 'routine'
        ? `routine-${step.index}`
        : null
  const beatScript =
    step.kind === 'routine'
      ? stretchBeats(step.c.routine[step.index].holdSeconds, step.c.routine[step.index].sets)
      : TEST_BEATS
  const { beat, done: beatDone, skip: skipBeats } = useBeats(beatKey, beatScript)

  // 캐릭터 자세·강조 부위
  let pose: string | null = null
  let highlight: string[] = []
  let poseSide: Side = side
  if (step.kind === 'test' || step.kind === 'testPaint') {
    // 준비 카운트다운 동안은 가만히 있다가 "시작"에 맞춰 자세를 잡는다. 다 끝나면 자세를 유지한다
    pose = beatDone || posing(beat) ? (step.a.nextTest?.animationKey ?? null) : null
    poseSide = step.a.side
  } else if (step.kind === 'routine') {
    const r = step.c.routine[step.index]
    pose = posing(beat) ? r.animationKey : null
    highlight = r.targetZones.map((n) => zoneIdByName[n] ?? n)
    poseSide = step.side
  } else if (step.kind === 'result') {
    poseSide = step.side
  }

  const hasUsual = painted > 0 && Object.keys(ch.current?.ratios('usual') ?? {}).length > 0
  const hasFelt = painted > 0 && Object.keys(ch.current?.ratios('felt') ?? {}).length > 0
  const canPaint = step.kind === 'paint' || step.kind === 'testPaint'

  // 아래 서랍: 칠할 때는 접어서 캐릭터를 크게, 읽을 게 있을 때는 펼친다. 손잡이를 누르면 바꿀 수 있다.
  const stepKey = step.kind === 'routine' ? `routine${step.index}` : step.kind
  // 동작을 따라 해야 하는 단계(칠하기, 확인 동작, 스트레칭)는 접어 두고 캐릭터를 크게 보여 준다
  const followStep = canPaint || step.kind === 'test' || step.kind === 'routine'
  const sheetOpen = sheetOverride?.key === stepKey ? sheetOverride.open : !followStep
  const toggleSheet = () => setSheetOverride({ key: stepKey, open: !sheetOpen })

  let title: string
  let body: React.ReactNode = null
  let actions: React.ReactNode = null

  if (step.kind === 'paint') {
    title = `아픈 쪽 ${side === 'L' ? '왼쪽' : '오른쪽'} · 통증 ${pain}/10`
    body = (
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
      </>
    )
    actions = (
      <button className="primary" disabled={!hasUsual || busy} onClick={start}>
        {busy ? '살펴보는 중…' : hasUsual ? '쭉쌤, 봐 줘' : '먼저 아픈 곳을 칠해줘'}
      </button>
    )
  } else if ((step.kind === 'test' || step.kind === 'testPaint') && step.a.nextTest) {
    const a = step.a
    title = step.kind === 'test' ? `확인 동작 ${a.tests.length + 1}: ${a.nextTest!.name}` : '당긴 곳을 노란색으로 칠해줘'
    body = (
      <>
        <Candidates items={a.candidates.map((c) => ({ id: c.muscleId, name: c.name, share: c.share }))} />
        <Bubble>
          {a.nextTest!.guide}
          <br />
          캐릭터처럼 천천히 따라 해 봐.
        </Bubble>
      </>
    )
    const mini = (
      <div className="cands mini">
        의심: {a.candidates.slice(0, 3).map((c, i) => (
          <span key={c.muscleId}>
            {i > 0 && ' · '}
            {i === 0 ? <b>{c.name}</b> : c.name} {pct(c.share)}
          </span>
        ))}
      </div>
    )
    actions =
      step.kind === 'test' && !beatDone ? (
        <>
          <p className="guide">{a.nextTest!.guide}</p>
          <div className="choices">
            <button className="link" onClick={skipBeats}>
              바로 답할래
            </button>
          </div>
        </>
      ) : step.kind === 'test' ? (
        <>
        {!sheetOpen && mini}
        {!sheetOpen && <p className="guide">어땠어? {a.nextTest!.guide}</p>}
        <div className="choices grid">
          <button
            onClick={() => {
              setMode('paint')
              setStep({ kind: 'testPaint', a })
            }}
            disabled={busy}
          >
            당기는 곳 있어
          </button>
          <button onClick={() => answer(a, 'NONE')} disabled={busy}>
            아무 느낌 없어
          </button>
          <button className="warn" onClick={() => answer(a, 'HURT')} disabled={busy}>
            아파서 못 하겠어
          </button>
          <button className="link" onClick={() => skip(a)} disabled={busy}>
            바로 스트레칭 할래
          </button>
        </div>
        </>
      ) : (
        <div className="choices row">
          <button
            onClick={() => {
              ch.current?.clear('felt')
              setMode('rotate')
              setStep({ kind: 'test', a })
            }}
          >
            뒤로
          </button>
          <button className="primary" disabled={!hasFelt || busy} onClick={() => answer(a, 'FELT')}>
            {hasFelt ? '다 칠했어' : '당긴 곳을 칠해줘'}
          </button>
        </div>
      )
  } else if (step.kind === 'flagged') {
    title = '스트레칭은 잠깐 멈춰요'
    body = (
      <div className="alert">
        <b>지금은 스트레칭보다 진료가 먼저예요.</b>
        <p>
          저림, 마비, 다친 뒤 생긴 통증 같은 신호는 근육 문제가 아닐 수 있어요. 스트레칭을 권하지 않고, 병원에서 확인받기를
          권해요.
        </p>
        {step.reason && <p className="muted">{step.reason}</p>}
      </div>
    )
    actions = (
      <button className="primary" onClick={reset}>
        처음으로
      </button>
    )
  } else if (step.kind === 'result') {
    const c = step.c
    title = c.unsure || !c.topMuscle ? '가벼운 스트레칭을 추천해' : `${c.topMuscle.name}이(가) 가장 의심돼`
    body = <Result c={c} />
    actions = (
      <div className="choices row">
        <button onClick={reset}>처음으로</button>
        <button
          className="primary"
          disabled={c.routine.length === 0}
          onClick={() => setStep({ kind: 'routine', c, side: step.side, index: 0 })}
        >
          같이 시작하기
        </button>
      </div>
    )
  } else if (step.kind === 'routine') {
    const r = step.c.routine[step.index]
    title = `${step.index + 1}/${step.c.routine.length} · ${r.name}`
    body = (
      <div className="card">
        <div className="label">오늘 스트레칭</div>
        {step.c.routine.map((x, i) => (
          <p key={x.order} className={i === step.index ? 'now' : i < step.index ? 'muted' : ''}>
            {x.order}. {x.name} — {x.holdSeconds}초 × {x.sets}세트
          </p>
        ))}
      </div>
    )
    actions = (
      <Player
        c={step.c}
        index={step.index}
        beat={beat}
        onNext={() =>
          step.index + 1 < step.c.routine.length
            ? setStep({ ...step, index: step.index + 1 })
            : setStep({ kind: 'done', c: step.c })
        }
        onStop={() => setStep({ kind: 'done', c: step.c })}
      />
    )
  } else {
    title = '수고했어!'
    body = <Bubble>수고했어! 오늘은 여기까지. 스트레칭 중에 저리거나 찌릿했다면 쉬고, 계속되면 진료를 받아 봐.</Bubble>
    actions = (
      <button className="primary" onClick={reset}>
        처음으로
      </button>
    )
  }

  return (
    <div className="app" ref={appRef}>
      <section className="stage">
        <Stage
          characterRef={ch}
          pose={pose}
          side={poseSide}
          paintLayer={layer}
          highlight={highlight}
          yaw={yaw}
          wide={beatKey != null}
          viewNonce={viewNonce}
          insetTop={insets.top}
          insetBottom={insets.bottom}
          onPaint={onPaint}
          onReady={() => {
            // 화면 테스트(tests/e2e_test.py)가 부위 위치를 찾을 때 쓴다
            window.jj = ch.current
          }}
        />
      </section>

      {beat && <BeatCue beat={beat} top={insets.top} />}

      <header className="top" ref={topRef}>
        <div className="brand">
          <h1>쭉쌤</h1>
          {DEMO && <span className="demo" title="서버 없이 브라우저 안에서 같은 규칙으로 계산해요. 기록은 저장되지 않아요.">체험판</span>}
        </div>
        {canPaint && (
          <div className="modebar">
            <div className="seg glass">
              <button className={mode === 'paint' ? 'on' : ''} onClick={() => setMode('paint')}>
                칠하기
              </button>
              <button className={mode === 'rotate' ? 'on' : ''} onClick={() => setMode('rotate')}>
                돌리기
              </button>
            </div>
            <button
              className="ghost glass"
              onClick={() => {
                ch.current?.clear(step.kind === 'paint' ? 'usual' : 'felt')
                setPainted((n) => n + 1)
              }}
            >
              지우기
            </button>
          </div>
        )}
        {canPaint && (
          <div className="hint">
            {mode === 'paint'
              ? step.kind === 'paint'
                ? '아픈 곳을 손가락으로 칠해줘 · 두 손가락으로 확대'
                : '당긴 곳을 노란색으로 칠해줘 · 두 손가락으로 확대'
              : '드래그해서 돌려 봐 · 두 번 누르면 가까이'}
          </div>
        )}
      </header>

      <div className="dock" ref={dockRef}>
        <div className="views seg glass">
          {VIEWS.map((v) => (
            <button
              key={v.label}
              className={yaw === v.yaw ? 'on' : ''}
              onClick={() => {
                setYaw(v.yaw)
                setViewNonce((n) => n + 1)
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
        <section className={`sheet${sheetOpen ? ' open' : ''}`}>
          <button className="grip" onClick={toggleSheet} aria-expanded={sheetOpen}>
            <i />
            <span className="title">{title}</span>
            <span className="more">{sheetOpen ? '접기' : '펼치기'}</span>
          </button>
          {sheetOpen && (
            <div className="body">
              {body}
              <p className="foot">
                진단이 아니에요. 근육 데이터는 일반 해부학 지식으로 만든 샘플이고 전문가 검수 전이에요. 저림·마비·다친 뒤
                통증은 병원 먼저.
              </p>
            </div>
          )}
          {(error || actions) && (
            <div className="actions">
              {error && <div className="error">{error}</div>}
              {actions}
            </div>
          )}
        </section>
      </div>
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

function Result({ c }: { c: Conclusion }) {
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
    </>
  )
}

/** 화면 가운데 위에 뜨는 박자 표시: 준비·쉬기는 큰 숫자, 시작은 큰 글자, 동작 중은 빨간 점과 남은 초 */
function BeatCue({ beat, top }: { beat: Beat; top: number }) {
  if (beat.phase === 'hold') {
    return (
      <div className="beat live" style={{ top: top + 8 }} key="live">
        <i /> 동작 중 · {beat.label} · {beat.count}초
      </div>
    )
  }
  return (
    <div className={`beat big ${beat.phase}`} style={{ top: top + 8 }} key={`${beat.phase}${beat.count}`}>
      <b>{beat.phase === 'start' ? '시작!' : beat.count}</b>
      <span>{beat.phase === 'start' ? beat.label.replace('시작!', '').trim() || '따라 해!' : beat.label}</span>
    </div>
  )
}

/** 스트레칭 한 동작. 시간 진행은 App의 박자(beat)가 맡는다. */
function Player({ c, index, beat, onNext, onStop }: { c: Conclusion; index: number; beat: Beat | null; onNext: () => void; onStop: () => void }) {
  const r = c.routine[index]
  const finished = beat == null
  const timer = finished ? 0 : beat.phase === 'start' || beat.phase === 'hold' ? beat.count : r.holdSeconds
  const setNo = finished ? r.sets : Number(/(\d+)/.exec(beat.label)?.[1] ?? 1)
  const cue = finished
    ? '좋아, 잘했어!'
    : beat.phase === 'ready'
      ? `준비… ${beat.count}`
      : beat.phase === 'rest'
        ? `잠깐 풀어 · ${beat.count}초 뒤 다시`
        : beat.count <= 3
          ? `${beat.count}… 조금만 더`
          : '천천히 숨 쉬면서 버텨'

  return (
    <>
      <div className="player">
        <div className="timer">{timer}</div>
        <div className="pinfo">
          <div className="cue">{cue}</div>
          <div className="muted">
            세트 {setNo}/{r.sets} · 지금 푸는 곳: {r.targetMuscleName}
          </div>
          <div className="pguide">{r.guide}</div>
        </div>
      </div>
      <div className="choices row">
        <button className="warn" onClick={onStop}>
          아파서 중단
        </button>
        <button className="primary" onClick={onNext}>
          {index + 1 < c.routine.length ? '다음 동작' : '마치기'}
        </button>
      </div>
    </>
  )
}
