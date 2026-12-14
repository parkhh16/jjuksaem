package com.jjuksaem.assessment;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "평가", description = "아픈 곳 → 확인 동작 → 결론")
@RestController
@RequestMapping("/api/v1/assessments")
public class AssessmentController {

    private final AssessmentService service;

    public AssessmentController(AssessmentService service) {
        this.service = service;
    }

    @Operation(summary = "평가 시작", description = "칠한 부위 비율로 후보 근육과 첫 확인 동작을 돌려준다. 위험 신호가 있으면 FLAGGED로 끝난다.")
    @PostMapping
    public ResponseEntity<AssessmentResponse> create(@Valid @RequestBody AssessmentRequests.Create req) {
        AssessmentResponse res = service.create(req);
        return ResponseEntity.created(URI.create("/api/v1/assessments/" + res.id())).body(res);
    }

    @Operation(summary = "평가 상태 조회")
    @GetMapping("/{id}")
    public AssessmentResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @Operation(summary = "확인 동작 결과 제출", description = "최대 2회. 서버가 안내한 nextTest만 받는다.")
    @PostMapping("/{id}/test-results")
    public AssessmentResponse addTestResult(@PathVariable Long id, @Valid @RequestBody AssessmentRequests.AddTestResult req) {
        return service.addTestResult(id, req);
    }

    @Operation(summary = "결론 요청", description = "확인 동작을 다 하지 않아도 언제든 요청할 수 있다. 이미 결론이 났으면 같은 결론을 돌려준다.")
    @PostMapping("/{id}/conclusion")
    public ConclusionResponse conclude(@PathVariable Long id) {
        return service.conclude(id);
    }
}
