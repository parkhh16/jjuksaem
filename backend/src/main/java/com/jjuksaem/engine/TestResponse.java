package com.jjuksaem.engine;

/** 확인 동작에 대한 사용자 응답. */
public enum TestResponse {
    /** 당기거나 아픈 곳이 있었고 그 부위를 칠했다. */
    FELT,
    /** 아무 느낌이 없었다. */
    NONE,
    /** 아파서 동작을 끝까지 못 했다. */
    HURT
}
