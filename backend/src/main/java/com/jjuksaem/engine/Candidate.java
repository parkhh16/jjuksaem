package com.jjuksaem.engine;

/** 후보 근육과 전체 점수 중 차지하는 비율(0~1). */
public record Candidate(String muscleId, double share) {}
