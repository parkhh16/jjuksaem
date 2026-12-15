package com.jjuksaem.assessment;

import java.util.List;

/** 결론과 추천 세트. 결론 시점의 스냅샷으로 저장되어 다시 요청해도 같은 값을 돌려준다. */
public record ConclusionResponse(
        Long assessmentId,
        String engineVersion,
        boolean unsure,
        MuscleShare topMuscle,
        List<MuscleShare> candidates,
        Evidence evidence,
        Intensity intensity,
        List<RoutineStep> routine) {

    public record MuscleShare(String id, String name, double share) {}

    /** 왜 이 결론인지: 평소 아픈 곳과 확인 동작별 반응. */
    public record Evidence(List<String> usualZones, List<TestEvidence> tests) {}

    public record TestEvidence(String moveName, String response, List<String> zones) {}

    /** level 1~5. 통증이 심할수록 낮다. */
    public record Intensity(int level, String guide, List<String> cautions) {}

    public record RoutineStep(int order, String moveId, String name, String guide, String animationKey,
                              String targetMuscleId, String targetMuscleName, List<String> targetZones,
                              int holdSeconds, int sets) {}
}
