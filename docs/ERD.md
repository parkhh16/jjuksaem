# ERD

> 상태: **초안 (2026-12-15)**. DB는 PostgreSQL 16 + pgvector 기준.
> 어느 버전에서 만드는 테이블인지 표시했다. v0.2에서는 카탈로그와 평가 테이블만 만든다.

## 전체 구조

```mermaid
erDiagram
    ZONE ||--o{ MUSCLE_ZONE : ""
    MUSCLE ||--o{ MUSCLE_ZONE : ""
    MUSCLE ||--o{ MUSCLE_TEST_MOVE : ""
    MUSCLE ||--o{ MUSCLE_STRETCH_MOVE : ""
    MOVE ||--o{ MUSCLE_TEST_MOVE : ""
    MOVE ||--o{ MUSCLE_STRETCH_MOVE : ""

    MEMBER ||--o{ ASSESSMENT : ""
    ASSESSMENT ||--o{ ASSESSMENT_ZONE : ""
    ZONE ||--o{ ASSESSMENT_ZONE : ""
    ASSESSMENT ||--o{ TEST_RESULT : ""
    MOVE ||--o{ TEST_RESULT : ""
    TEST_RESULT ||--o{ TEST_RESULT_ZONE : ""
    ZONE ||--o{ TEST_RESULT_ZONE : ""
    ASSESSMENT ||--o{ ASSESSMENT_CANDIDATE : ""
    MUSCLE ||--o{ ASSESSMENT_CANDIDATE : ""

    ASSESSMENT ||--o{ ROUTINE_SESSION : ""
    MEMBER ||--o{ ROUTINE_SESSION : ""
    ROUTINE_SESSION ||--o{ ROUTINE_ITEM : ""
    MOVE ||--o{ ROUTINE_ITEM : ""
    MUSCLE ||--o{ ROUTINE_ITEM : ""

    MOVE ||--o{ MOVE_VIDEO : ""
    EXERCISE_VIDEO ||--o{ MOVE_VIDEO : ""

    GUIDE_DOCUMENT ||--o{ GUIDE_CHUNK : ""

    MEMBER ||--o{ SUBSCRIPTION : ""
    MEMBER ||--o{ PAYMENT : ""
    PAYMENT ||--o{ PAYMENT_EVENT : ""

    ZONE {
        varchar id PK "f_armpit"
        varchar name "겨드랑이"
        char view "F 또는 B"
        boolean sided "좌우 구분 여부"
        numeric dx
        numeric y
        numeric rx
        numeric ry
        numeric side_x "옆모습 좌표 (없으면 null)"
        numeric side_y
        numeric side_rx
        numeric side_ry
    }
    MUSCLE {
        varchar id PK "levator"
        varchar name "견갑거근"
    }
    MUSCLE_ZONE {
        varchar muscle_id PK
        varchar zone_id PK
        int ord "0 = 근육 위치"
        numeric weight "1.0 / 0.6"
    }
    MOVE {
        varchar id PK "neckFlexDiag"
        varchar name
        text test_guide "확인 동작 안내 (없으면 스트레칭 전용)"
        text stretch_guide
        varchar animation_key
    }
    MUSCLE_TEST_MOVE {
        varchar muscle_id PK
        varchar move_id PK
    }
    MUSCLE_STRETCH_MOVE {
        varchar muscle_id PK
        varchar move_id PK
        int ord
    }
    MEMBER {
        bigint id PK
        varchar email UK
        varchar password_hash
        varchar nickname
        timestamptz created_at
    }
    ASSESSMENT {
        bigint id PK
        bigint member_id FK "비회원이면 null"
        char side "L R B"
        smallint pain_before "0~10"
        varchar status "IN_PROGRESS CONCLUDED FLAGGED"
        varchar input_text "채팅 원문 (선택)"
        varchar flag_reason "위험 신호로 중단된 경우"
        timestamptz created_at
        timestamptz concluded_at
    }
    ASSESSMENT_ZONE {
        bigint assessment_id PK
        varchar zone_id PK
        numeric ratio "칠한 비율 0~1"
    }
    TEST_RESULT {
        bigint id PK
        bigint assessment_id FK
        smallint seq "1, 2"
        varchar move_id FK
        varchar response "FELT NONE HURT"
        timestamptz created_at
    }
    TEST_RESULT_ZONE {
        bigint test_result_id PK
        varchar zone_id PK
        numeric ratio
    }
    ASSESSMENT_CANDIDATE {
        bigint assessment_id PK
        varchar muscle_id PK
        numeric share "최종 추정 비율"
        smallint rank_no
    }
    ROUTINE_SESSION {
        bigint id PK
        bigint assessment_id FK
        bigint member_id FK
        smallint intensity_level "강도 단계"
        smallint pain_before
        smallint pain_after
        timestamptz started_at
        timestamptz completed_at
    }
    ROUTINE_ITEM {
        bigint session_id PK
        smallint ord PK
        varchar move_id FK
        varchar target_muscle_id FK
        int duration_sec
        boolean completed
    }
    EXERCISE_VIDEO {
        bigint id PK
        varchar external_id UK "국민체력100 영상 ID"
        varchar title
        varchar body_part
        varchar url
        timestamptz synced_at
    }
    MOVE_VIDEO {
        varchar move_id PK
        bigint video_id PK
    }
    GUIDE_DOCUMENT {
        bigint id PK
        varchar title
        varchar source_name "출처 기관"
        varchar source_url
        varchar license "공공누리 유형 등"
        timestamptz fetched_at
    }
    GUIDE_CHUNK {
        uuid id PK "Spring AI vector_store 테이블"
        text content
        jsonb metadata "document_id, muscle_id 등"
        vector embedding
    }
    SUBSCRIPTION {
        bigint id PK
        bigint member_id FK
        varchar plan
        varchar status "ACTIVE CANCELED EXPIRED"
        timestamptz current_period_end
    }
    PAYMENT {
        bigint id PK
        bigint member_id FK
        varchar order_id UK
        varchar idempotency_key UK
        int amount
        varchar status "READY PAID FAILED CANCELED"
        varchar pg_payment_key
        timestamptz requested_at
        timestamptz approved_at
    }
    PAYMENT_EVENT {
        bigint id PK
        bigint payment_id FK
        varchar event_id UK "웹훅 중복 수신 방지"
        varchar type
        jsonb payload
        timestamptz received_at
    }
```

## 테이블 그룹별 설명

| 그룹 | 테이블 | 버전 | 설명 |
|---|---|---|---|
| 카탈로그 | ZONE, MUSCLE, MUSCLE_ZONE, MOVE, MUSCLE_TEST_MOVE, MUSCLE_STRETCH_MOVE | v0.2 | 프로토타입 `kb.js`를 옮긴 것. 코드가 아니라 데이터로 관리 |
| 평가 | ASSESSMENT, ASSESSMENT_ZONE, TEST_RESULT, TEST_RESULT_ZONE, ASSESSMENT_CANDIDATE | v0.2 | 평가 한 번의 입력과 결과를 남김. 같은 입력이면 같은 결과가 나오는지 다시 확인할 수 있게 |
| 회원 | MEMBER | v0.5 | v0.2~v0.4는 비회원으로 동작 |
| 루틴 | ROUTINE_SESSION, ROUTINE_ITEM | v0.5 | 동작별 전후 통증 점수 통계의 원천 데이터 |
| 공공데이터 | EXERCISE_VIDEO, MOVE_VIDEO | v0.6 | 외부 API 결과를 저장해서 API 장애 때도 동작 |
| RAG | GUIDE_DOCUMENT, GUIDE_CHUNK | v0.4 | GUIDE_CHUNK는 Spring AI PgVectorStore가 관리하는 테이블 |
| 결제 | SUBSCRIPTION, PAYMENT, PAYMENT_EVENT | v0.7 | 멱등성 키와 웹훅 이벤트 ID에 유니크 제약 |

## 설계 메모

- **카탈로그 ID는 문자열**(`f_armpit`, `levator`)로 둔다. 프로토타입·프론트·테스트 코드에서 같은 ID를 쓰고, 데이터 검수 때 사람이 읽기 쉽다.
- **평가 입력을 전부 남긴다.** 규칙을 바꿨을 때 과거 입력으로 다시 돌려 결과가 어떻게 바뀌는지 비교할 수 있다(회귀 테스트 데이터로도 사용).
- **ASSESSMENT_CANDIDATE는 결론 시점의 스냅샷**이다. 진행 중 점수는 매번 입력에서 다시 계산하므로 저장하지 않는다.
- **채팅 대화 기록은 Redis**(TTL 1일)에 두고 DB에는 남기지 않는다. 원문은 ASSESSMENT.input_text에만 선택적으로 저장한다.
- **결제는 상태 변경 이력을 PAYMENT_EVENT로** 남기고, 같은 웹훅이 두 번 와도 event_id 유니크 제약으로 한 번만 처리한다.
- 건강 관련 정보가 들어가므로 회원 탈퇴 시 평가·루틴 기록 삭제 정책을 v0.5에서 정한다.
