package com.jjuksaem.common;

import org.springframework.http.HttpStatus;

public enum ErrorCode {
    INVALID_REQUEST(HttpStatus.BAD_REQUEST, "요청 값이 올바르지 않습니다."),
    NO_VALID_ZONE(HttpStatus.BAD_REQUEST, "카탈로그에 있는 부위가 하나도 없습니다."),
    UNEXPECTED_TEST_MOVE(HttpStatus.BAD_REQUEST, "지금 해야 할 확인 동작이 아닙니다."),
    ASSESSMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "평가를 찾을 수 없습니다."),
    ASSESSMENT_FLAGGED(HttpStatus.CONFLICT, "위험 신호로 중단된 평가입니다. 진료를 먼저 권합니다."),
    ASSESSMENT_CONCLUDED(HttpStatus.CONFLICT, "이미 결론이 난 평가입니다."),
    NO_MORE_TESTS(HttpStatus.CONFLICT, "더 할 확인 동작이 없습니다. 결론을 요청하세요."),
    CONCURRENT_UPDATE(HttpStatus.CONFLICT, "같은 평가에 동시에 요청이 들어왔습니다. 다시 시도하세요."),
    NO_MATCHING_MUSCLE(HttpStatus.UNPROCESSABLE_CONTENT, "칠한 부위에 맞는 근육 데이터가 없습니다.");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() { return status; }
    public String defaultMessage() { return defaultMessage; }
}
