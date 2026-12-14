package com.jjuksaem.assessment;

import com.jjuksaem.engine.Side;
import com.jjuksaem.engine.TestResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.Map;

public final class AssessmentRequests {

    public record Create(
            @Schema(description = "칠한 부위 비율. 프론트가 칠한 점을 부위별로 센 값", example = "{\"b_armpitBack\": 0.6, \"f_armpit\": 0.4}")
            @NotEmpty Map<String, Double> zoneRatios,
            @Schema(description = "아픈 쪽", example = "R") @NotNull Side side,
            @Schema(description = "통증 점수 0~10", example = "4") @NotNull @Min(0) @Max(10) Integer painBefore,
            @Schema(description = "채팅 원문 (선택). 위험 신호 확인에 쓴다", example = "오른쪽 겨드랑이 뒤가 땡겨") @Size(max = 500) String inputText) {}

    public record AddTestResult(
            @Schema(description = "방금 한 확인 동작 ID (서버가 안내한 nextTest와 같아야 함)", example = "overheadTri") @NotBlank String moveId,
            @Schema(description = "FELT 당긴 곳 있음 / NONE 느낌 없음 / HURT 아파서 못 함", example = "FELT") @NotNull TestResponse response,
            @Schema(description = "FELT일 때 같이 당긴 부위 비율", example = "{\"f_armpit\": 1.0}") Map<String, Double> zoneRatios) {}

    private AssessmentRequests() {}
}
