// 체험판 규칙(src/demo/)과 백엔드 규칙 엔진이 같은 답을 내는지 비교한다.
// 같은 입력을 양쪽에 보내 평가 진행·결론·오류 응답을 모두 비교한다. 입력은 고정 시드로 만든다.
//
// 준비: 백엔드 실행 (localhost:8080)       cd backend && ./gradlew bootRun
// 실행: node frontend/tests/parity_test.mjs   (Node 22.18 이상: .ts 파일을 그대로 읽는다)
// 환경변수: API=백엔드 주소, N=무작위 시나리오 수 (기본 300)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const API = process.env.API ?? 'http://localhost:8080/api/v1'
const N = Number(process.env.N ?? 300)

const { createDemoApi } = await import(path.join(here, '../src/demo/server.ts'))
const { ApiError } = await import(path.join(here, '../src/apiError.ts'))
const demoCatalog = JSON.parse(fs.readFileSync(path.join(here, '../src/demo/catalog.json'), 'utf8'))
const demo = createDemoApi(demoCatalog, { delayMs: 0 })

async function http(p, body) {
  const res = await fetch(API + p, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok) return { error: { status: res.status, code: json?.code, message: json?.message } }
  return { ok: json }
}
async function local(fn) {
  try {
    return { ok: await fn() }
  } catch (e) {
    if (e instanceof ApiError) return { error: { status: e.status, code: e.code, message: e.message } }
    throw e
  }
}
const server = {
  start: (z, side, pain, text) => http('/assessments', { zoneRatios: z, side, painBefore: pain, inputText: text }),
  testResult: (id, moveId, response, z) => http(`/assessments/${id}/test-results`, { moveId, response, zoneRatios: z }),
  conclude: (id) => http(`/assessments/${id}/conclusion`, {}),
}
const mine = {
  start: (...a) => local(() => demo.start(...a)),
  testResult: (...a) => local(() => demo.testResult(...a)),
  conclude: (...a) => local(() => demo.conclude(...a)),
}

// 평가 ID는 양쪽이 다르므로 뺀다. 비율이 같은 부위는 어느 쪽이 먼저 와도 같다고 본다 (서버는 JSON 저장 후 순서가 바뀔 수 있다).
const byRatio = (a, b) => b.ratio - a.ratio || a.zoneId.localeCompare(b.zoneId)
function canon(x) {
  if (!x?.ok) return x
  const v = structuredClone(x.ok)
  delete v.id
  delete v.assessmentId
  if (v.usualZones?.[0]?.zoneId) v.usualZones.sort(byRatio)
  for (const t of v.tests ?? []) if (t.zones?.[0]?.zoneId) t.zones.sort(byRatio)
  if (v.evidence) {
    v.evidence.usualZones.sort()
    for (const t of v.evidence.tests) t.zones.sort()
  }
  return { ok: v }
}
function diff(a, b, at = '') {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 0.0011 ? null : `${at}: ${a} != ${b}`
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b ? null : `${at}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`
  if (Array.isArray(a) !== Array.isArray(b)) return `${at}: 배열 여부 다름`
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) {
    const d = diff(a[k], b[k], `${at}.${k}`)
    if (d) return d
  }
  return null
}

let checks = 0
const failures = []
async function both(name, label, call) {
  const [s, m] = [await call(server), await call(mine)]
  checks++
  const d = diff(canon(s), canon(m))
  if (d) failures.push(`${name} / ${label}${d}`)
  return [s, m]
}

// 고정 시드 난수
let seed = 20261215
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const pick = (arr) => arr[Math.floor(rnd() * arr.length)]
const zoneIds = demoCatalog.zones.map((z) => z.id)
function randomZones(max) {
  const z = {}
  const n = 1 + Math.floor(rnd() * max)
  for (let i = 0; i < n; i++) z[pick(zoneIds)] = Math.round((0.05 + rnd()) * 1000) / 1000
  return z
}

async function scenario(name, zones, side, pain, text, answers) {
  const [s, m] = await both(name, 'start', (api) => api.start(zones, side, pain, text))
  if (!s.ok || !m.ok) return
  let sid = s.ok.id, mid = m.ok.id, cur = s.ok
  for (const ans of answers) {
    if (!cur.nextTest || ans === 'stop') break
    const z = ans === 'FELT' ? randomZones(3) : undefined
    const [s2, m2] = await both(name, `test ${cur.nextTest.moveId} ${ans}`, (api) =>
      api.testResult(api === server ? sid : mid, cur.nextTest.moveId, ans, z))
    if (!s2.ok) break
    cur = s2.ok
  }
  await both(name, 'conclude', (api) => api.conclude(api === server ? sid : mid))
  await both(name, 'conclude again', (api) => api.conclude(api === server ? sid : mid))
}

// 0) 카탈로그가 서버와 같은지 (tools/gen-catalog.mjs를 다시 돌리지 않았으면 여기서 걸린다)
{
  const s = await http('/catalog')
  checks++
  const d = diff(s.ok, demoCatalog, 'catalog')
  if (d) failures.push(d)
}

// 1) 부위 하나씩
for (const z of zoneIds) await scenario(`zone ${z}`, { [z]: 1 }, 'R', 5, undefined, ['NONE', 'NONE'])

// 2) 무작위 조합과 무작위 응답
for (let i = 0; i < N; i++) {
  const answers = Array.from({ length: 3 }, () => pick(['FELT', 'FELT', 'NONE', 'HURT', 'stop']))
  await scenario(`random ${i}`, randomZones(4), pick(['L', 'R', 'B']), Math.floor(rnd() * 11), undefined, answers)
}

// 3) 위험 신호와 오류 응답
await scenario('risk', { f_forearm: 1 }, 'R', 3, '팔이 저려요', ['NONE'])
await scenario('risk none', { f_forearm: 1 }, 'R', 3, '그냥 뻐근해요', ['NONE'])
await both('empty zones', 'start', (api) => api.start({}, 'L', 3))
await both('unknown zone', 'start', (api) => api.start({ nope: 1 }, 'L', 3))
{
  const [s, m] = await both('errors', 'start', (api) => api.start({ b_armpitBack: 1 }, 'R', 4))
  const id = (api) => (api === server ? s.ok.id : m.ok.id)
  await both('errors', 'wrong move', (api) => api.testResult(id(api), 'no_such_move', 'NONE'))
  await both('errors', 'felt without zones', (api) => api.testResult(id(api), s.ok.nextTest.moveId, 'FELT', {}))
  const [s2] = await both('errors', 'first test', (api) => api.testResult(id(api), s.ok.nextTest.moveId, 'NONE'))
  if (s2.ok?.nextTest) await both('errors', 'second test', (api) => api.testResult(id(api), s2.ok.nextTest.moveId, 'NONE'))
  await both('errors', 'no more tests', (api) => api.testResult(id(api), 'x', 'NONE'))
  await both('errors', 'conclude', (api) => api.conclude(id(api)))
  await both('errors', 'after conclude', (api) => api.testResult(id(api), 'x', 'NONE'))
}
{
  const [s, m] = await both('flagged', 'start', (api) => api.start({ [zoneIds[0]]: 1 }, 'L', 2, '넘어졌어요'))
  const id = (api) => (api === server ? s.ok.id : m.ok.id)
  await both('flagged', 'test', (api) => api.testResult(id(api), 'x', 'NONE'))
  await both('flagged', 'conclude', (api) => api.conclude(id(api)))
}

console.log(`비교 ${checks}건, 다름 ${failures.length}건`)
for (const f of failures.slice(0, 20)) console.log('  ' + f)
process.exit(failures.length ? 1 : 0)
