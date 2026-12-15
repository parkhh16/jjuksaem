package com.jjuksaem.engine;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * 원인 근육 추정 규칙 엔진. 스프링·DB에 의존하지 않는다.
 * 같은 카탈로그와 같은 입력이면 항상 같은 결과를 낸다.
 * 규칙 설명은 README "추정 방식" 참고. 규칙을 바꾸면 VERSION을 올린다.
 */
public final class InferenceEngine {

    public static final String VERSION = "1.0.0";

    static final int CANDIDATE_POOL = 5;
    static final int MAX_TESTS = 2;
    static final double CONFIDENT_SHARE = 0.60;
    static final double UNSURE_SHARE = 0.35;
    static final double SECOND_MUSCLE_SHARE = 0.22;
    static final double TOP_TEST_BONUS = 0.08;
    static final int MAX_ROUTINE = 4;

    private final Catalog catalog;

    public InferenceEngine(Catalog catalog) {
        this.catalog = catalog;
    }

    /** 카탈로그에 없는 부위와 0 이하 값을 버리고 합이 1이 되게 맞춘다. */
    public Map<String, Double> normalize(Map<String, Double> zoneRatios) {
        Map<String, Double> kept = new LinkedHashMap<>();
        if (zoneRatios != null) {
            zoneRatios.forEach((zone, ratio) -> {
                if (ratio != null && ratio > 0 && catalog.zones().containsKey(zone)) {
                    kept.put(zone, ratio);
                }
            });
        }
        double sum = kept.values().stream().mapToDouble(Double::doubleValue).sum();
        if (sum > 0) {
            kept.replaceAll((zone, ratio) -> ratio / sum);
        }
        return kept;
    }

    /** 평소 아픈 곳과 확인 동작 결과로 근육별 점수를 처음부터 다시 계산한다. */
    public Map<String, Double> scores(Map<String, Double> usualZones, List<TestObservation> observations) {
        Map<String, Double> usual = normalize(usualZones);
        Map<String, Double> scores = new LinkedHashMap<>();
        for (var muscle : catalog.muscles().values()) {
            double v = muscle.overlap(usual);
            if (v > 0) {
                scores.put(muscle.id(), v);
            }
        }
        for (var obs : observations) {
            apply(scores, obs);
        }
        return scores;
    }

    private void apply(Map<String, Double> scores, TestObservation obs) {
        Map<String, Double> felt = obs.response() == TestResponse.FELT ? normalize(obs.zoneRatios()) : Map.of();
        scores.replaceAll((muscleId, score) -> {
            var muscle = catalog.muscles().get(muscleId);
            boolean stretched = muscle.testMoves().contains(obs.moveId());
            double f = muscle.overlap(felt);
            double factor = switch (obs.response()) {
                case HURT -> stretched ? 1.3 : 0.9;
                case NONE -> stretched ? 0.45 : 1.15;
                case FELT -> stretched ? 0.5 + 2 * f : 0.85 + 0.4 * f;
            };
            return score * factor;
        });
    }

    /** 점수를 비율로 바꿔 높은 순으로 정렬한다. 동점이면 카탈로그 순서를 따른다. */
    public List<Candidate> rank(Map<String, Double> scores) {
        double total = scores.values().stream().mapToDouble(Double::doubleValue).sum();
        if (total <= 0) {
            return List.of();
        }
        List<Candidate> list = new ArrayList<>();
        scores.forEach((id, v) -> list.add(new Candidate(id, v / total)));
        list.sort(Comparator.comparingDouble(Candidate::share).reversed());
        return list;
    }

    /**
     * 다음에 시킬 확인 동작. 더 할 필요가 없으면 비어 있다.
     * 상위 후보를 "늘어나는 근육 / 안 늘어나는 근육"으로 가장 고르게 나누는 동작을 고른다.
     */
    public Optional<String> nextTest(Map<String, Double> scores, List<String> doneMoves) {
        List<Candidate> ranked = rank(scores);
        if (ranked.isEmpty() || doneMoves.size() >= MAX_TESTS) {
            return Optional.empty();
        }
        if (ranked.getFirst().share() >= CONFIDENT_SHARE && !doneMoves.isEmpty()) {
            return Optional.empty();
        }
        List<Candidate> pool = ranked.subList(0, Math.min(CANDIDATE_POOL, ranked.size()));
        Set<String> options = new LinkedHashSet<>();
        for (var c : pool) {
            for (String t : catalog.muscles().get(c.muscleId()).testMoves()) {
                if (!doneMoves.contains(t)) {
                    options.add(t);
                }
            }
        }
        Set<String> topTests = catalog.muscles().get(pool.getFirst().muscleId()).testMoves();
        String best = null;
        double bestValue = Double.NEGATIVE_INFINITY;
        for (String t : options) {
            double on = 0, off = 0;
            for (var c : pool) {
                if (catalog.muscles().get(c.muscleId()).testMoves().contains(t)) {
                    on += c.share();
                } else {
                    off += c.share();
                }
            }
            double value = (pool.size() == 1 ? on : 1 - Math.abs(on - off)) + (topTests.contains(t) ? TOP_TEST_BONUS : 0);
            if (value > bestValue) {
                bestValue = value;
                best = t;
            }
        }
        return Optional.ofNullable(best);
    }

    /** 결론과 추천 동작. 후보가 없으면 비어 있다. */
    public Optional<Conclusion> conclude(Map<String, Double> usualZones, List<TestObservation> observations) {
        Map<String, Double> scores = scores(usualZones, observations);
        List<Candidate> ranked = rank(scores);
        if (ranked.isEmpty()) {
            return Optional.empty();
        }
        Candidate top = ranked.getFirst();
        Candidate second = ranked.size() > 1 ? ranked.get(1) : null;
        boolean unsure = second != null && top.share() < UNSURE_SHARE;

        Set<String> moves = new LinkedHashSet<>(catalog.muscles().get(top.muscleId()).stretchMoves());
        if (second != null && second.share() >= SECOND_MUSCLE_SHARE) {
            catalog.muscles().get(second.muscleId()).stretchMoves().stream()
                    .limit(unsure ? 2 : 1)
                    .forEach(moves::add);
        }
        Set<String> hurt = new LinkedHashSet<>();
        observations.stream().filter(o -> o.response() == TestResponse.HURT).forEach(o -> hurt.add(o.moveId()));

        List<Candidate> top3 = ranked.subList(0, Math.min(3, ranked.size()));
        Map<String, Double> usual = normalize(usualZones);
        List<Conclusion.RoutineItem> routine = moves.stream()
                .filter(m -> !hurt.contains(m))
                .limit(MAX_ROUTINE)
                .map(m -> new Conclusion.RoutineItem(m, targetMuscle(m, top3, usual)))
                .toList();
        return Optional.of(new Conclusion(List.copyOf(top3), unsure, routine));
    }

    /** 이 동작이 주로 늘리는 근육: 상위 후보 중 그 동작을 쓰는 근육, 없으면 평소 아픈 곳과 가장 많이 겹치는 근육. */
    private String targetMuscle(String moveId, List<Candidate> top3, Map<String, Double> usual) {
        for (var c : top3) {
            if (catalog.muscles().get(c.muscleId()).stretchMoves().contains(moveId)) {
                return c.muscleId();
            }
        }
        String best = null;
        double bestValue = Double.NEGATIVE_INFINITY;
        for (var muscle : catalog.muscles().values()) {
            if (!muscle.stretchMoves().contains(moveId)) {
                continue;
            }
            double v = muscle.overlap(usual);
            if (v > bestValue) {
                bestValue = v;
                best = muscle.id();
            }
        }
        return best;
    }
}
