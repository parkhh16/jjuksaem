# API (v0.2)

실행 중인 서버의 `/swagger-ui.html`에서 전체 명세를 볼 수 있다. 여기에는 흐름만 정리한다.

## 흐름

```
POST /api/v1/assessments                       칠한 부위 비율로 평가 시작
  → 후보 근육 + nextTest(첫 확인 동작)
POST /api/v1/assessments/{id}/test-results     nextTest 결과 제출 (최대 2회)
  → 다시 계산한 후보 + 다음 nextTest (없으면 null)
POST /api/v1/assessments/{id}/conclusion       언제든 요청 가능. 이미 결론이 났으면 같은 결과
  → 결론 근육, 근거, 강도 안내, 추천 세트
GET  /api/v1/assessments/{id}                  현재 상태
GET  /api/v1/catalog                           부위·근육·동작 데이터
```

## 요청 예시

```json
// POST /api/v1/assessments
{
  "zoneRatios": {"b_armpitBack": 0.6, "f_armpit": 0.4},
  "side": "R",
  "painBefore": 4,
  "inputText": "오른쪽 겨드랑이 뒤가 땡겨"
}

// POST /api/v1/assessments/{id}/test-results
{"moveId": "overheadTri", "response": "FELT", "zoneRatios": {"b_armpitBack": 1.0}}
```

- `zoneRatios`: 프론트가 칠한 점을 부위별로 센 값. 서버가 카탈로그에 없는 부위를 버리고 합이 1이 되게 맞춘다.
- `response`: `FELT` 당긴 곳 있음 / `NONE` 느낌 없음 / `HURT` 아파서 못 함.
- `inputText`에 위험 신호 표현(저림, 마비, 다침 등)이 있으면 `status: FLAGGED`로 끝나고 추천하지 않는다.

## 에러 응답

```json
{"code": "UNEXPECTED_TEST_MOVE", "message": "지금 해야 할 확인 동작은 overheadTri입니다.", "traceId": "3f2a9c1d"}
```

| 코드 | 상태 | 상황 |
|---|---|---|
| INVALID_REQUEST | 400 | 필수 값 누락, 통증 점수 범위 밖 |
| NO_VALID_ZONE | 400 | 카탈로그에 있는 부위가 없음 |
| UNEXPECTED_TEST_MOVE | 400 | 서버가 안내한 확인 동작이 아님 |
| ASSESSMENT_NOT_FOUND | 404 | 없는 평가 |
| ASSESSMENT_FLAGGED | 409 | 위험 신호로 중단된 평가 |
| ASSESSMENT_CONCLUDED | 409 | 이미 결론이 난 평가에 확인 동작 제출 |
| NO_MORE_TESTS | 409 | 확인 동작이 더 필요 없음 |
| CONCURRENT_UPDATE | 409 | 같은 평가에 동시에 같은 순번 제출 |
| NO_MATCHING_MUSCLE | 422 | 칠한 부위에 맞는 근육 데이터 없음 |
