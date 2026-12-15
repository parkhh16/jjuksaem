package com.jjuksaem.assessment;

import com.jjuksaem.catalog.CatalogService;
import com.jjuksaem.common.ApiException;
import com.jjuksaem.common.ErrorCode;
import com.jjuksaem.engine.Catalog;
import com.jjuksaem.engine.Conclusion;
import com.jjuksaem.engine.InferenceEngine;
import com.jjuksaem.engine.RiskKeywordDetector;
import com.jjuksaem.engine.TestObservation;
import com.jjuksaem.engine.TestResponse;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AssessmentService {

    static final int HOLD_SECONDS = 30;
    static final int SETS = 2;
    private static final List<String> CAUTIONS = List.of(
            "반동 없이 천천히, 끝 지점에서 버티기",
            "숨은 참지 말고 내쉬면서 조금 더",
            "날카롭게 찌르거나 저리면 바로 멈추기");

    private final AssessmentRepository assessments;
    private final TestResultRepository testResults;
    private final CatalogService catalogService;
    private final RiskKeywordDetector riskDetector = new RiskKeywordDetector();

    public AssessmentService(AssessmentRepository assessments, TestResultRepository testResults, CatalogService catalogService) {
        this.assessments = assessments;
        this.testResults = testResults;
        this.catalogService = catalogService;
    }

    @Transactional
    public AssessmentResponse create(AssessmentRequests.Create req) {
        InferenceEngine engine = catalogService.engine();
        Map<String, Double> zones = engine.normalize(req.zoneRatios());
        if (zones.isEmpty()) {
            throw new ApiException(ErrorCode.NO_VALID_ZONE);
        }
        var risk = riskDetector.detect(req.inputText());
        Assessment saved = assessments.save(risk.isPresent()
                ? Assessment.flagged(req.side(), req.painBefore(), zones, InferenceEngine.VERSION, "위험 신호 표현: " + risk.get())
                : Assessment.start(req.side(), req.painBefore(), zones, InferenceEngine.VERSION));
        return view(saved, List.of());
    }

    @Transactional(readOnly = true)
    public AssessmentResponse get(Long id) {
        Assessment a = find(id);
        return view(a, testResults.findByAssessmentIdOrderBySeq(id));
    }

    @Transactional
    public AssessmentResponse addTestResult(Long id, AssessmentRequests.AddTestResult req) {
        Assessment a = find(id);
        requireInProgress(a);
        List<TestResult> done = testResults.findByAssessmentIdOrderBySeq(id);
        InferenceEngine engine = catalogService.engine();
        String expected = engine.nextTest(engine.scores(a.getZoneRatios(), observations(done)), moveIds(done))
                .orElseThrow(() -> new ApiException(ErrorCode.NO_MORE_TESTS));
        if (!expected.equals(req.moveId())) {
            throw new ApiException(ErrorCode.UNEXPECTED_TEST_MOVE, "지금 해야 할 확인 동작은 " + expected + "입니다.");
        }
        Map<String, Double> felt = req.response() == TestResponse.FELT ? engine.normalize(req.zoneRatios()) : Map.of();
        if (req.response() == TestResponse.FELT && felt.isEmpty()) {
            throw new ApiException(ErrorCode.NO_VALID_ZONE, "FELT 응답에는 당긴 부위가 하나 이상 있어야 합니다.");
        }
        testResults.saveAndFlush(new TestResult(id, done.size() + 1, req.moveId(), req.response(), felt));
        return view(a, testResults.findByAssessmentIdOrderBySeq(id));
    }

    /** 이미 결론이 났으면 저장된 결론을 그대로 돌려준다 (같은 요청을 여러 번 보내도 결과가 같다). */
    @Transactional
    public ConclusionResponse conclude(Long id) {
        Assessment a = find(id);
        if (a.getStatus() == AssessmentStatus.CONCLUDED) {
            return a.getResult();
        }
        requireInProgress(a);
        List<TestResult> done = testResults.findByAssessmentIdOrderBySeq(id);
        Conclusion c = catalogService.engine().conclude(a.getZoneRatios(), observations(done))
                .orElseThrow(() -> new ApiException(ErrorCode.NO_MATCHING_MUSCLE));
        ConclusionResponse response = toResponse(a, done, c);
        a.conclude(response);
        return response;
    }

    private ConclusionResponse toResponse(Assessment a, List<TestResult> done, Conclusion c) {
        Catalog catalog = catalogService.catalog();
        List<ConclusionResponse.MuscleShare> candidates = c.candidates().stream()
                .map(x -> new ConclusionResponse.MuscleShare(x.muscleId(), catalog.muscles().get(x.muscleId()).name(), round(x.share())))
                .toList();
        var evidence = new ConclusionResponse.Evidence(
                zoneNames(a.getZoneRatios()),
                done.stream().map(t -> new ConclusionResponse.TestEvidence(
                        catalog.moves().get(t.getMoveId()).name(), t.getResponse().name(), zoneNames(t.getZoneRatios()))).toList());
        var intensity = intensity(a.getPainBefore());
        List<ConclusionResponse.RoutineStep> routine = new java.util.ArrayList<>();
        for (int i = 0; i < c.routine().size(); i++) {
            var item = c.routine().get(i);
            var move = catalog.moves().get(item.moveId());
            var target = item.targetMuscleId() == null ? null : catalog.muscles().get(item.targetMuscleId());
            routine.add(new ConclusionResponse.RoutineStep(i + 1, move.id(), move.name(), move.stretchGuide(), move.animationKey(),
                    target == null ? null : target.id(), target == null ? null : target.name(),
                    target == null ? List.of() : target.zones().stream().limit(2).map(zw -> catalog.zones().get(zw.zoneId()).name()).toList(),
                    HOLD_SECONDS, SETS));
        }
        return new ConclusionResponse(a.getId(), a.getEngineVersion(), c.unsure(), candidates.getFirst(), candidates, evidence, intensity, routine);
    }

    static ConclusionResponse.Intensity intensity(int pain) {
        if (pain >= 7) {
            return new ConclusionResponse.Intensity(2, "아주 살살, 당김이 10점 중 2~3점", CAUTIONS);
        }
        if (pain >= 4) {
            return new ConclusionResponse.Intensity(3, "기분 좋게 당기는 정도, 10점 중 4~6점", CAUTIONS);
        }
        return new ConclusionResponse.Intensity(4, "기분 좋게 당기는 정도, 10점 중 4~6점", CAUTIONS);
    }

    private AssessmentResponse view(Assessment a, List<TestResult> done) {
        Catalog catalog = catalogService.catalog();
        InferenceEngine engine = catalogService.engine();
        List<AssessmentResponse.CandidateView> candidates = List.of();
        AssessmentResponse.NextTest next = null;
        if (a.getStatus() != AssessmentStatus.FLAGGED) {
            var scores = engine.scores(a.getZoneRatios(), observations(done));
            candidates = engine.rank(scores).stream().limit(5)
                    .map(x -> new AssessmentResponse.CandidateView(x.muscleId(), catalog.muscles().get(x.muscleId()).name(), round(x.share())))
                    .toList();
            if (a.getStatus() == AssessmentStatus.IN_PROGRESS) {
                next = engine.nextTest(scores, moveIds(done))
                        .map(catalog.moves()::get)
                        .map(m -> new AssessmentResponse.NextTest(m.id(), m.name(), m.testGuide(), m.animationKey()))
                        .orElse(null);
            }
        }
        return new AssessmentResponse(a.getId(), a.getStatus(), a.getSide().name(), a.getPainBefore(),
                zoneShares(a.getZoneRatios()), candidates,
                done.stream().map(t -> new AssessmentResponse.TestView(t.getSeq(), t.getMoveId(),
                        catalog.moves().get(t.getMoveId()).name(), t.getResponse().name(), zoneShares(t.getZoneRatios()))).toList(),
                next, a.getFlagReason());
    }

    private Assessment find(Long id) {
        return assessments.findById(id).orElseThrow(() -> new ApiException(ErrorCode.ASSESSMENT_NOT_FOUND));
    }

    private static void requireInProgress(Assessment a) {
        switch (a.getStatus()) {
            case FLAGGED -> throw new ApiException(ErrorCode.ASSESSMENT_FLAGGED);
            case CONCLUDED -> throw new ApiException(ErrorCode.ASSESSMENT_CONCLUDED);
            case IN_PROGRESS -> { }
        }
    }

    private static List<TestObservation> observations(List<TestResult> done) {
        return done.stream().map(TestResult::toObservation).toList();
    }

    private static List<String> moveIds(List<TestResult> done) {
        return done.stream().map(TestResult::getMoveId).toList();
    }

    private List<AssessmentResponse.ZoneShare> zoneShares(Map<String, Double> ratios) {
        Catalog catalog = catalogService.catalog();
        return ratios.entrySet().stream()
                .filter(e -> catalog.zones().containsKey(e.getKey()))
                .sorted(Map.Entry.<String, Double>comparingByValue(Comparator.reverseOrder()))
                .map(e -> new AssessmentResponse.ZoneShare(e.getKey(), catalog.zones().get(e.getKey()).name(), round(e.getValue())))
                .toList();
    }

    private List<String> zoneNames(Map<String, Double> ratios) {
        return zoneShares(ratios).stream().map(AssessmentResponse.ZoneShare::name).toList();
    }

    private static double round(double v) {
        return Math.round(v * 1000) / 1000.0;
    }
}
