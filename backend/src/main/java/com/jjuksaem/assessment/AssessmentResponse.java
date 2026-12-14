package com.jjuksaem.assessment;

import java.util.List;

/** 평가 진행 상태. nextTest가 null이면 결론을 요청하면 된다. */
public record AssessmentResponse(
        Long id,
        AssessmentStatus status,
        String side,
        int painBefore,
        List<ZoneShare> usualZones,
        List<CandidateView> candidates,
        List<TestView> tests,
        NextTest nextTest,
        String flagReason) {

    public record ZoneShare(String zoneId, String name, double ratio) {}

    public record CandidateView(String muscleId, String name, double share) {}

    public record TestView(int seq, String moveId, String moveName, String response, List<ZoneShare> zones) {}

    public record NextTest(String moveId, String name, String guide, String animationKey) {}
}
