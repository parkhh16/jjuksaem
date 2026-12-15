package com.jjuksaem.engine;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.DisplayNameGeneration;
import org.junit.jupiter.api.DisplayNameGenerator;
import org.junit.jupiter.api.Test;

@DisplayNameGeneration(DisplayNameGenerator.ReplaceUnderscores.class)
class InferenceEngineTest {

    private final InferenceEngine engine = new InferenceEngine(CatalogFixture.load());

    private static final Map<String, Double> ARMPIT = Map.of("b_armpitBack", 0.5, "f_armpit", 0.5);
    private static final Map<String, Double> OUTER_THIGH = Map.of("f_outerThigh", 0.5, "b_hipSide", 0.3, "f_kneeOut", 0.2);
    private static final Map<String, Double> NECK_AND_SCAPULA = Map.of("b_neckSide", 0.4, "f_neck", 0.2, "b_scapIn", 0.4);

    @Test
    void 겨드랑이_뒤쪽과_겨드랑이를_칠하면_광배근이_1위다() {
        var ranked = engine.rank(engine.scores(ARMPIT, List.of()));

        assertThat(ranked.getFirst().muscleId()).isEqualTo("lat");
        assertThat(ranked).extracting(Candidate::muscleId).contains("teres", "subscap");
    }

    @Test
    void 허벅지_바깥쪽과_골반_옆과_무릎_바깥쪽을_칠하면_장경인대가_1위다() {
        var ranked = engine.rank(engine.scores(OUTER_THIGH, List.of()));

        assertThat(ranked.getFirst().muscleId()).isEqualTo("tfl");
        assertThat(ranked.getFirst().share()).isGreaterThan(0.5);
    }

    @Test
    void 확인_동작을_두_번_다_느낌_없음으로_답하면_불확실_결론이_나온다() {
        List<TestObservation> obs = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            var next = engine.nextTest(engine.scores(NECK_AND_SCAPULA, obs), obs.stream().map(TestObservation::moveId).toList());
            assertThat(next).isPresent();
            obs.add(new TestObservation(next.get(), TestResponse.NONE, Map.of()));
        }

        var conclusion = engine.conclude(NECK_AND_SCAPULA, obs).orElseThrow();

        assertThat(conclusion.unsure()).isTrue();
        assertThat(conclusion.top().share()).isLessThan(InferenceEngine.UNSURE_SHARE);
        assertThat(conclusion.routine()).hasSizeBetween(2, InferenceEngine.MAX_ROUTINE);
    }

    @Test
    void 확인_동작은_최대_두_번까지만_시킨다() {
        var scores = engine.scores(NECK_AND_SCAPULA, List.of());

        assertThat(engine.nextTest(scores, List.of("hug", "neckFlexDiag"))).isEmpty();
    }

    @Test
    void 아파서_못_한_동작은_추천_세트에서_빠진다() {
        String first = engine.nextTest(engine.scores(ARMPIT, List.of()), List.of()).orElseThrow();
        var obs = List.of(new TestObservation(first, TestResponse.HURT, Map.of()));

        var conclusion = engine.conclude(ARMPIT, obs).orElseThrow();

        assertThat(conclusion.routine()).extracting(Conclusion.RoutineItem::moveId).doesNotContain(first);
    }

    @Test
    void 확인_동작에서_1위_근육_자리가_당기면_한_번으로_끝난다() {
        String first = engine.nextTest(engine.scores(OUTER_THIGH, List.of()), List.of()).orElseThrow();
        var obs = List.of(new TestObservation(first, TestResponse.FELT, Map.of("f_outerThigh", 1.0)));

        var scores = engine.scores(OUTER_THIGH, obs);

        assertThat(engine.rank(scores).getFirst().share()).isGreaterThanOrEqualTo(InferenceEngine.CONFIDENT_SHARE);
        assertThat(engine.nextTest(scores, List.of(first))).isEmpty();
    }

    @Test
    void 아무_느낌_없음은_그_동작이_늘리는_근육의_점수를_낮춘다() {
        String first = engine.nextTest(engine.scores(NECK_AND_SCAPULA, List.of()), List.of()).orElseThrow();
        var before = engine.rank(engine.scores(NECK_AND_SCAPULA, List.of()));
        var after = engine.rank(engine.scores(NECK_AND_SCAPULA, List.of(new TestObservation(first, TestResponse.NONE, Map.of()))));

        var catalog = CatalogFixture.load();
        for (var c : after) {
            double was = before.stream().filter(b -> b.muscleId().equals(c.muscleId())).findFirst().orElseThrow().share();
            if (catalog.muscles().get(c.muscleId()).testMoves().contains(first)) {
                assertThat(c.share()).as(c.muscleId()).isLessThan(was);
            } else {
                assertThat(c.share()).as(c.muscleId()).isGreaterThan(was);
            }
        }
    }

    @Test
    void 같은_입력이면_항상_같은_결과가_나온다() {
        var a = engine.conclude(NECK_AND_SCAPULA, List.of(new TestObservation("hug", TestResponse.FELT, Map.of("b_scapIn", 1.0))));
        var b = engine.conclude(NECK_AND_SCAPULA, List.of(new TestObservation("hug", TestResponse.FELT, Map.of("b_scapIn", 1.0))));

        assertThat(a).isEqualTo(b);
    }

    @Test
    void 카탈로그에_없는_부위는_무시하고_비율을_다시_맞춘다() {
        var normalized = engine.normalize(Map.of("b_armpitBack", 2.0, "f_armpit", 2.0, "nowhere", 5.0, "b_calf", -1.0));

        assertThat(normalized).containsOnlyKeys("b_armpitBack", "f_armpit");
        assertThat(normalized.values().stream().mapToDouble(Double::doubleValue).sum()).isCloseTo(1.0, org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void 겹치는_근육이_없으면_결론이_비어_있다() {
        assertThat(engine.conclude(Map.of("nowhere", 1.0), List.of())).isEmpty();
        assertThat(engine.nextTest(Map.of(), List.of())).isEmpty();
    }

    @Test
    void 추천_동작마다_늘어나는_근육이_정해진다() {
        var conclusion = engine.conclude(OUTER_THIGH, List.of()).orElseThrow();

        assertThat(conclusion.routine()).isNotEmpty().allSatisfy(item -> assertThat(item.targetMuscleId()).isNotNull());
        assertThat(conclusion.routine().getFirst().targetMuscleId()).isEqualTo("tfl");
    }

    @Test
    void 저림_같은_위험_신호를_찾는다() {
        var detector = new RiskKeywordDetector();

        assertThat(detector.detect("오른팔이 손끝까지 저려요")).contains("저려");
        assertThat(detector.detect("넘어졌는데 무릎이 아파")).contains("넘어졌");
        assertThat(detector.detect("어깨가 뻐근해")).isEmpty();
    }
}
