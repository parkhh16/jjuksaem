package com.jjuksaem.engine;

import java.util.List;

/**
 * 평가 결론.
 * @param candidates 상위 후보 (최대 3개)
 * @param unsure 1위 비율이 낮아 "A 또는 B"로 안내해야 하는지
 * @param routine 추천 동작 (최대 4개, 순서대로). 아파서 못 한 확인 동작은 빠진다.
 */
public record Conclusion(List<Candidate> candidates, boolean unsure, List<RoutineItem> routine) {

    public Candidate top() {
        return candidates.getFirst();
    }

    /** 추천 동작과 그 동작이 주로 늘리는 근육. */
    public record RoutineItem(String moveId, String targetMuscleId) {}
}
