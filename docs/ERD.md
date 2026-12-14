# ERD

> 상태: **v0.2 범위 확정안 (2026-12-15)**. DB는 PostgreSQL 16.
> 테이블은 각 버전을 시작할 때, 그 버전의 API가 무엇을 읽고 쓰는지에서 출발해 설계한다. 지금은 v0.2 테이블만 정한다.

## 1. 출발점: v0.2 API가 하는 일

| API | 읽는 것 | 쓰는 것 |
|---|---|---|
| `GET /api/v1/catalog` | 부위, 근육, 동작, 근육-부위 연결, 근육-동작 연결 | |
| `POST /api/v1/assessments` (칠한 부위 비율, 좌우, 통증 점수) | 카탈로그 | 평가 1건 |
| `POST /api/v1/assessments/{id}/test-results` (동작, 응답, 당긴 부위 비율) | 평가, 이전 확인 동작 결과, 카탈로그 | 확인 동작 결과 1건 |
| `POST /api/v1/assessments/{id}/conclusion` | 평가, 확인 동작 결과 전부, 카탈로그 | 평가 결과 (결론 근육, 비율, 추천 동작) |

여기서 나온 질문 세 가지로 테이블 모양을 정했다.

1. **부위 비율 같은 입력값을 따로 테이블로 뺄 것인가?** → 빼지 않고 `jsonb`로 둔다. 항상 평가 한 건을 통째로 읽고, 부위별로 따로 조회하거나 다른 테이블과 조인하는 일이 v0.2에는 없다.
2. **진행 중 후보 점수를 저장할 것인가?** → 저장하지 않는다. 입력(칠한 부위, 확인 동작 결과)이 있으면 엔진이 언제든 다시 계산한다. 결론 시점의 결과만 남긴다.
3. **부위 좌표를 DB에 둘 것인가?** → 두지 않는다. 좌표는 화면(2D·3D 모델)이 정하는 것이라 프론트 데이터로 둔다. 서버는 부위 ID와 이름만 안다.

## 2. v0.2 테이블 (7개)

```mermaid
erDiagram
    ZONE ||--o{ MUSCLE_ZONE : "근육 위치·통증 부위"
    MUSCLE ||--o{ MUSCLE_ZONE : ""
    MUSCLE ||--o{ MUSCLE_MOVE : "확인 동작·스트레칭"
    MOVE ||--o{ MUSCLE_MOVE : ""
    ASSESSMENT ||--o{ TEST_RESULT : "최대 2회"
    MOVE ||--o{ TEST_RESULT : ""
    MUSCLE ||--o{ ASSESSMENT : "결론 근육"

    ZONE {
        varchar id PK "f_armpit"
        varchar name "겨드랑이"
        char view "F 앞 / B 뒤"
        boolean sided "좌우 구분"
        smallint sort_order
    }
    MUSCLE {
        varchar id PK "levator"
        varchar name "견갑거근"
        smallint sort_order
    }
    MUSCLE_ZONE {
        varchar muscle_id PK, FK
        varchar zone_id PK, FK
        numeric weight "1.0 근육 위치 / 0.6 통증이 퍼지는 곳"
        smallint sort_order
    }
    MOVE {
        varchar id PK "neckFlexDiag"
        varchar name "겨드랑이 쳐다보기"
        text test_guide "확인 동작 안내, 없으면 스트레칭 전용"
        text stretch_guide
        varchar animation_key "프론트 동작 데이터 키"
        smallint sort_order
    }
    MUSCLE_MOVE {
        varchar muscle_id PK, FK
        varchar move_id PK, FK
        varchar role PK "TEST / STRETCH"
        smallint sort_order "TEST 비교 순서 / STRETCH 추천 순서"
    }
    ASSESSMENT {
        bigint id PK
        char side "L / R / B"
        smallint pain_before "0~10"
        jsonb zone_ratios "칠한 부위 비율 {zoneId: 0.4, ...}"
        varchar status "IN_PROGRESS / CONCLUDED / FLAGGED"
        varchar flag_reason "위험 신호로 중단된 경우"
        varchar engine_version "결과를 낸 규칙 엔진 버전"
        varchar result_muscle_id FK "결론 1위 근육"
        jsonb result "결론 스냅샷: 상위 후보 비율, 추천 동작"
        timestamptz created_at
        timestamptz concluded_at
    }
    TEST_RESULT {
        bigint id PK
        bigint assessment_id FK
        smallint seq "1, 2 (assessment_id와 함께 유니크)"
        varchar move_id FK
        varchar response "FELT / NONE / HURT"
        jsonb zone_ratios "당긴 부위 비율, NONE이면 빈 값"
        timestamptz created_at
    }
```

## 3. 테이블마다 왜 있는지

| 테이블 | 쓰는 API | 없으면 생기는 문제 |
|---|---|---|
| ZONE | 카탈로그, 입력 검증 | 클라이언트가 보낸 부위 ID가 맞는지 확인할 수 없음 |
| MUSCLE | 카탈로그, 결론 | 결론 근육 이름을 보여줄 수 없음 |
| MUSCLE_ZONE | 초기 점수 계산, 확인 동작 결과 반영 | 엔진이 근육 점수를 계산할 수 없음 |
| MOVE | 확인 동작 안내, 스트레칭 세트 | 동작 안내 문구와 애니메이션 키가 코드에 박힘 |
| MUSCLE_MOVE | 확인 동작 선택, 스트레칭 세트 구성 | 어떤 동작이 어떤 근육을 늘리는지 알 수 없음 |
| ASSESSMENT | 평가 전체 | 진행 상태와 입력을 보관할 곳이 없음 |
| TEST_RESULT | 확인 동작 결과 반영, 결론 근거 표시 | 결론 카드에 "어떤 동작 때 어디가 당겼는지"를 보여줄 수 없음 |

## 4. 설계 메모

- **카탈로그 테이블마다 sort_order**를 둔다. 동점일 때 엔진은 순서가 앞선 근육·동작을 고르므로, 순서를 저장하지 않으면 DB 조회 순서에 따라 결과가 달라질 수 있다. 테스트(`DB에_적재한_카탈로그가_프로토타입_데이터와_같다`)로 순서까지 같은지 확인한다.
- **카탈로그 ID는 문자열**(`f_armpit`, `levator`)이다. 프론트 모델 데이터, 테스트 코드, 데이터 검수 문서에서 같은 ID를 쓰고 사람이 읽기 쉽다.
- **확인 동작과 스트레칭을 한 테이블(MUSCLE_MOVE)의 role로 구분**한다. 두 관계의 모양(근육-동작)이 같아서 테이블을 나눌 이유가 없다.
- **engine_version**을 남긴다. 규칙을 바꾼 뒤 과거 입력으로 다시 돌려 결과가 어떻게 바뀌는지 비교할 수 있다. 이 데이터가 엔진 회귀 테스트 자료가 된다.
- **jsonb 컬럼은 서버에서 읽을 때 부위 ID를 다시 검증**한다. 카탈로그에서 지운 부위가 남아 있어도 엔진이 깨지지 않게 한다.
- 비회원으로 동작하므로 v0.2에는 회원 테이블이 없다. v0.5에서 `ASSESSMENT.member_id`를 추가한다.

## 5. 이후 버전에서 설계할 것 (아직 확정하지 않음)

| 버전 | 예상 테이블 | 설계 때 따져볼 것 |
|---|---|---|
| v0.4 | 근거 문서, 문서 조각(벡터) | 출처·라이선스 기록, Spring AI 벡터 테이블과의 관계 |
| v0.5 | 회원, 루틴 기록 | 통계 쿼리 모양을 먼저 정하고 정규화 수준 결정. 탈퇴 시 건강 관련 기록 삭제 정책 |
| v0.6 | 외부 영상, 동작-영상 연결 | 외부 ID 유니크, 동기화 시각 |
| v0.7 | 구독, 결제, 결제 이벤트 | 멱등성 키·웹훅 이벤트 ID 유니크 제약, 상태 전이 |
