# 작업 규칙

> 상태: **초안 (2026-12-15)**. 코드 작성 전에 정한 규칙이며, 바꾸면 이유를 PLAN.md 결정 기록에 남긴다.

## 1. 디렉터리

```
jjuksaem/
├── prototype/          v0.1 웹 프로토타입 (참고용, 기능 추가하지 않음)
├── backend/            Spring Boot (v0.2~)
├── frontend/           React + three.js (v0.3~). src/character/ 캐릭터·칠하기·자세, tests/ 화면 흐름 테스트
├── tools/              gen-catalog.mjs (kb.js → 시드 SQL·테스트 JSON), model/ (캐릭터 모델 다듬기 Blender 스크립트)
├── docs/               PLAN.md, ERD.md, CONVENTIONS.md, api/
└── docker-compose.yml  (v0.9~)
```

## 2. 백엔드 패키지

도메인별로 나누고, 각 도메인 안에서 계층을 나눈다.

```
com.jjuksaem
├── catalog/       부위·근육·동작 조회
├── assessment/    평가 진행 (API, 서비스, 저장)
├── engine/        추정 규칙 엔진 (스프링 의존 없음)
├── ai/            LLM 구조화, RAG 설명
├── routine/       루틴 생성·기록·통계
├── member/        회원·인증
├── payment/       구독·결제
├── external/      공공데이터 API 클라이언트
└── common/        예외, 응답 형식, 설정
```

| 규칙 | 내용 |
|---|---|
| 엔진 분리 | `engine` 패키지는 Spring, JPA를 import하지 않는다. 순수 Java 입력 → 출력으로만 동작하고, 단위 테스트로 검증한다 |
| 엔티티 노출 금지 | 컨트롤러는 엔티티를 직접 반환하지 않고 DTO(`record`)를 반환한다 |
| 트랜잭션 | 서비스 계층에서만 `@Transactional`을 건다. 조회는 `readOnly = true` |
| 외부 호출 | LLM·공공데이터·결제 호출은 트랜잭션 밖에서 한다 |
| 설정값 | 키·비밀번호는 환경변수로만 받는다. 레포에 커밋하지 않는다 |

## 3. API

| 항목 | 규칙 |
|---|---|
| 경로 | `/api/v1/...`, 복수형 명사 (`/api/v1/assessments/{id}/test-results`) |
| 성공 응답 | 데이터 그대로 반환 (감싸지 않음) |
| 실패 응답 | `{ "code": "ASSESSMENT_NOT_FOUND", "message": "...", "traceId": "..." }` |
| 에러 코드 | 도메인_상황 대문자 (`PAYMENT_DUPLICATED`, `AI_PARSE_FAILED`) |
| 검증 | 요청 DTO에 Bean Validation, 실패 시 400 |
| 문서 | springdoc-openapi로 자동 생성, 주요 API는 `docs/api/`에 예시 추가 |

## 4. AI 사용 규칙

| 규칙 | 내용 |
|---|---|
| 판단 금지 | LLM 결과로 근육 점수나 추천 동작을 바꾸지 않는다. LLM은 부위 ID·좌우·위험 신호 추출과 결과 설명만 한다 |
| 출력 검증 | LLM 출력은 JSON 스키마로 검증하고, 카탈로그에 없는 부위 ID는 버린다 |
| 대체 경로 | 검증 실패·타임아웃(3초)·오류 시 키워드 방식으로 처리하고 로그를 남긴다 |
| 위험 신호 | 키워드 규칙과 LLM 중 하나라도 위험 신호를 잡으면 중단한다 (OR 조건) |
| RAG 근거 | 설명에는 출처(문서명)를 붙인다. 검색 결과가 없으면 "관련 근거를 찾지 못했다"고 답한다 |
| 테스트 | LLM 호출은 테스트에서 목(mock)으로 대체한다. 실제 호출 테스트는 별도 태그로 분리 |
| 개인정보 | LLM에 회원 식별 정보(이메일, 이름)를 보내지 않는다 |
| 출력 범위 | LLM 구조화 출력은 대사(`dialogue`), 표정(`emotion`), 분류값(부위 ID, `GOOD/PAIN/TIRED/STOP`, 위험 신호)까지만. 동작 ID·시간·강도는 받지 않는다 |
| 정해진 값만 | `emotion`, 분류값은 enum으로 검증하고 목록 밖 값은 기본값으로 바꾼다 |
| 페르소나 | 쭉쌤은 진단하지 않는다. 진단명이 나오면 공감 후 전문가 상담을 권한다 |
| 건강정보 저장 | 사용자가 말한 진단명·병력은 DB와 대화 메모리에 장기 저장하지 않는다 |

## 5. 테스트

| 대상 | 방식 | 필수 여부 |
|---|---|---|
| 규칙 엔진 | 단위 테스트, 시나리오별 기대 결과 (예: 겨드랑이 뒤 → 광배근 1위) | 필수 |
| 서비스 | Mockito | 주요 흐름 |
| 저장소·API | `@SpringBootTest` + MockMvc + embedded PostgreSQL (`PostgresTestBase` 상속) | 주요 API |
| 결제 멱등성 | 같은 요청 동시 2회 → 결제 1건 | v0.8 필수 |
| 화면 흐름 | 실제 백엔드 + 헤드리스 크롬, 칠하기는 실제 포인터 드래그 (`frontend/tests/e2e_test.py`). 체험판 빌드에도 같은 테스트를 돌린다 | 필수 (v0.3~) |
| 체험판 규칙 비교 | 같은 입력을 백엔드와 `frontend/src/demo/`에 보내 응답 전체를 비교 (`frontend/tests/parity_test.mjs`) | 규칙·카탈로그를 바꿀 때 필수 |
| 카탈로그 일치 | `prototype/kb.js` → `node tools/gen-catalog.mjs` → 시드 SQL·테스트 JSON. CI가 다시 생성해서 차이가 있으면 실패 | 필수 |

테스트 이름은 한글로 상황과 기대 결과를 쓴다. 예: `겨드랑이_뒤쪽만_칠하면_광배근이_1위다()`

## 6. Git

| 항목 | 규칙 |
|---|---|
| 브랜치 | `main` (항상 빌드·테스트 통과), 작업은 `feat/v0.2-engine` 같은 브랜치 |
| 커밋 메시지 | `feat: 평가 생성 API 추가`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:` + 한글 설명 |
| 단위 | 한 커밋에 한 가지 변경 |
| PR | 버전 단위로 main에 병합, 설명에 완료 기준 체크리스트 |

## 7. 문서 작성

- README와 문서는 사실만 쓴다. 만들지 않은 기능을 만든 것처럼 쓰지 않는다.
- 표현은 겸손하게 쓴다. "직접 설계한", "완벽한" 같은 표현을 쓰지 않는다.
- 데이터 출처와 한계(전문가 검수 전 등)를 숨기지 않는다.
