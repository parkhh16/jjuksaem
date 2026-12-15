// prototype/kb.js → backend 카탈로그 시드 SQL + 테스트용 JSON + 체험판 카탈로그 JSON
// 실행: node tools/gen-catalog.mjs
// 좌표(dx, y, rx, ry, s)는 화면 데이터라 서버로 옮기지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'prototype/kb.js'), 'utf8'), ctx);
const { ZONES, MOVES, MUSCLES } = ctx.window;

const q = (s) => (s == null || s === '' ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);
const lines = ['-- 자동 생성 파일: tools/gen-catalog.mjs (원본 prototype/kb.js). 직접 고치지 말 것.', ''];

lines.push('INSERT INTO zone (id, name, view, sided, sort_order) VALUES');
lines.push(Object.entries(ZONES).map(([id, z], i) =>
  `  (${q(id)}, ${q(z.n)}, ${q(z.v.toUpperCase())}, ${z.dx ? 'TRUE' : 'FALSE'}, ${i})`).join(',\n') + ';', '');

lines.push('INSERT INTO muscle (id, name, sort_order) VALUES');
lines.push(Object.entries(MUSCLES).map(([id, m], i) => `  (${q(id)}, ${q(m.n)}, ${i})`).join(',\n') + ';', '');

lines.push('INSERT INTO move (id, name, test_guide, stretch_guide, animation_key, sort_order) VALUES');
lines.push(Object.entries(MOVES).map(([id, m], i) =>
  `  (${q(id)}, ${q(m[0])}, ${q(m[1])}, ${q(m[2])}, ${q(m[3])}, ${i})`).join(',\n') + ';', '');

const mz = [], mm = [];
for (const [id, m] of Object.entries(MUSCLES)) {
  m.z.forEach((z, i) => mz.push(`  (${q(id)}, ${q(z)}, ${i === 0 ? '1.0' : '0.6'}, ${i})`));
  m.t.forEach((t, i) => mm.push(`  (${q(id)}, ${q(t)}, 'TEST', ${i})`));
  m.s.forEach((s, i) => mm.push(`  (${q(id)}, ${q(s)}, 'STRETCH', ${i})`));
}
lines.push('INSERT INTO muscle_zone (muscle_id, zone_id, weight, sort_order) VALUES');
lines.push(mz.join(',\n') + ';', '');
lines.push('INSERT INTO muscle_move (muscle_id, move_id, role, sort_order) VALUES');
lines.push(mm.join(',\n') + ';', '');

const sqlPath = path.join(root, 'backend/src/main/resources/db/migration/V2__catalog_seed.sql');
fs.mkdirSync(path.dirname(sqlPath), { recursive: true });
fs.writeFileSync(sqlPath, lines.join('\n'));

const json = {
  zones: Object.fromEntries(Object.entries(ZONES).map(([id, z]) => [id, { name: z.n, view: z.v.toUpperCase(), sided: !!z.dx }])),
  muscles: Object.fromEntries(Object.entries(MUSCLES).map(([id, m]) => [id, {
    name: m.n, zones: m.z.map((z, i) => ({ zoneId: z, weight: i === 0 ? 1.0 : 0.6 })), tests: m.t, stretches: m.s,
  }])),
  moves: Object.fromEntries(Object.entries(MOVES).map(([id, m]) => [id, {
    name: m[0], testGuide: m[1] || null, stretchGuide: m[2], animationKey: m[3],
  }])),
};
const jsonPath = path.join(root, 'backend/src/test/resources/catalog.json');
fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
fs.writeFileSync(jsonPath, JSON.stringify(json, null, 2));
// 체험판(frontend demo 모드)이 쓰는 카탈로그. GET /api/v1/catalog 응답과 같은 모양.
const demo = {
  zones: Object.entries(ZONES).map(([id, z]) => ({ id, name: z.n, view: z.v.toUpperCase(), sided: !!z.dx })),
  muscles: Object.entries(MUSCLES).map(([id, m]) => ({
    id, name: m.n, zones: m.z.map((z, i) => ({ zoneId: z, weight: i === 0 ? 1.0 : 0.6 })), testMoves: m.t, stretchMoves: m.s,
  })),
  moves: Object.entries(MOVES).map(([id, m]) => ({
    id, name: m[0], testGuide: m[1] || null, stretchGuide: m[2] || null, animationKey: m[3] || null,
  })),
};
const demoPath = path.join(root, 'frontend/src/demo/catalog.json');
fs.mkdirSync(path.dirname(demoPath), { recursive: true });
fs.writeFileSync(demoPath, JSON.stringify(demo, null, 1) + '\n');
console.log(`zones ${Object.keys(ZONES).length}, muscles ${Object.keys(MUSCLES).length}, moves ${Object.keys(MOVES).length}, muscle_zone ${mz.length}, muscle_move ${mm.length}`);
