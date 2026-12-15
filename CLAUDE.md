# CLAUDE.md

이 레포에서 작업하는 AI 에이전트가 가장 먼저 읽는 문서다.

## 먼저 읽을 것 (순서대로)

1. `README.md` — 프로젝트 소개와 추정 방식
2. `docs/PLAN.md` — 원칙, 기술 스택, 단계별 완료 기준, 결정 기록
3. `docs/ERD.md` — 테이블 설계 (버전마다 API에서 출발해 설계)
4. `docs/CONVENTIONS.md` — 패키지 구조, API·AI·테스트·Git 규칙

## 프로젝트 한 줄 요약

아픈 곳을 말하거나 캐릭터에 칠하면, 규칙 엔진으로 원인이 될 수 있는 근육을 추정해 스트레칭을 안내하는 서비스.

## 현재 상태

- v0.1 웹 프로토타입 완료 (`prototype/`). 데이터는 `prototype/kb.js`.
- v0.2 백엔드 기초 + 규칙 엔진 완료 (`backend/`, PR #1로 main에 병합).
- 다음 작업: **v0.3 3D 프론트 (사람형 캐릭터)**. 완료 기준은 `docs/PLAN.md` 5장. LLM 문장 구조화와 루틴 상태 머신은 v0.4로 미뤘다 (`docs/PLAN.md` 결정 기록).

## 절대 지킬 것

- 근육 판단은 규칙 엔진이 한다. LLM 결과로 점수나 추천을 바꾸지 않는다.
- 위험 신호(저림, 마비, 외상 등)가 있으면 추천하지 않고 진료를 안내한다.
- 비밀키는 커밋하지 않는다.
- `prototype/`에는 기능을 더 추가하지 않는다 (참고용).
- 문서는 사실만, 겸손한 표현으로 쓴다.

## 작업 방식

- 큰 작업은 시작 전에 이해한 내용과 계획을 짧게 요약해서 사용자에게 확인받는다.
- 문서와 코드가 다르면 임의로 고치지 말고 사용자에게 먼저 묻는다.
- 기술 선택을 바꾸면 `docs/PLAN.md` 결정 기록에 날짜와 이유를 남긴다.
- 버전이 끝나면 README의 계획 표와 이 파일의 "현재 상태"를 갱신한다.

## 사용자 선호

- 답은 짧고 직설적으로, 비교는 표로.
- 틀린 걸 지적하면 인정하고 바로 고친다.

## 실행·테스트

```bash
# 프로토타입 실행
cd prototype && python3 -m http.server 8000

# 프로토타입 화면 흐름 테스트 (헤드리스 크롬, 폰 화면 크기)
pip install playwright
CHROME=/usr/bin/google-chrome python3 prototype/tests/e2e_test.py
```

```bash
# 백엔드 테스트 (embedded PostgreSQL이 자동으로 뜸, Docker 불필요)
cd backend && ./gradlew test

# 백엔드 실행 (로컬 PostgreSQL 필요: backend/compose.yaml)
cd backend && docker compose up -d && ./gradlew bootRun
# Swagger: http://localhost:8080/swagger-ui.html

# 카탈로그 데이터를 바꿨으면 (prototype/kb.js 수정 후)
node tools/gen-catalog.mjs
```

- 규칙 엔진: `backend/src/main/java/com/jjuksaem/engine/` (스프링 의존 없음). 규칙을 바꾸면 `InferenceEngine.VERSION`을 올린다.
- 이 작업 환경에서 Docker Hub 이미지는 받을 수 없다. `dockerd`는 띄울 수 있지만 이미지 pull이 막혀 있다.

## 프로토타입 공개 페이지

- 사용자가 폰으로 확인하는 페이지: claude.ai 아티팩트 `https://claude.ai/artifact/JjVm3pcZsQdz82ctX5fwvj`
- 아티팩트 slug: `8f9a51b7-811f-4d1e-aa52-bd4be35129f4` (파일: `index.html`, `kb.js`)
- 프로토타입을 고치면 같은 slug로 다시 게시한다. 새 아티팩트를 만들지 않는다.
- 레포의 `prototype/`과 게시된 파일이 같아야 한다.

## Git

- 작업은 `feat/...` 브랜치에서 하고 PR로 main에 병합한다. main에 바로 push하지 않는다.
- PR 설명에 `docs/PLAN.md`의 해당 버전 완료 기준을 체크리스트로 붙인다.

## 환경 메모

- 클라우드 작업 환경에서는 Maven Central(`repo.maven.apache.org`)과 Gradle(`services.gradle.org`) 접근이 허용돼 있다.
- Android 빌드용 구글 저장소는 허용돼 있지 않다.
- 에뮬레이터는 실행할 수 없다. 화면 확인은 헤드리스 크롬(Playwright)으로 한다.
- 클라우드 작업 공간 파일은 세션이 끝나면 다른 세션에서 볼 수 없다. 남겨야 할 것은 전부 레포에 커밋한다.
